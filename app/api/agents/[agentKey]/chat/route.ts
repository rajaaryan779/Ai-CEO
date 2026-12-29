import { getOrCreateDirectObjective } from "@/lib/agents/direct-objective";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { normalizeChatReply, resolveAgentChat, withoutToolRefusals } from "@/lib/agents/chat";
import { TASK_PRIORITIES } from "@/lib/agents/priority";
import { readJsonObject } from "@/lib/api/guards";
import { companySituation } from "@/lib/agents/ceo-context";
import { EXECUTIVE_ROSTER } from "@/lib/agents/roster";
import { generateTextForAgent, resolveAgentModelConfig, streamPayloadForAgent, type PromptPayload } from "@/lib/agents/llm-adapter";
import { appendLocalMessage, getLocalMessages } from "@/lib/agents/local-store";
import {
  estimateTokens,
  formatCompactedMemory,
  getOrCreateActiveSession,
  loadSessionTurns,
  recordSessionTurn,
  rotateSession,
  shouldRotateSession,
} from "@/lib/agents/session";
import { planForObjective } from "@/lib/agents/ceo";
import { researchForChat } from "@/lib/intelligence/chat-research";
import { crawlWebsite } from "@/lib/intelligence/crawler";
import { listDeliverables } from "@/lib/intelligence/deliverables";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { knowledgePack } from "@/lib/knowledge/cag";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { isPublicHttpsUrl } from "@/lib/marketing/seo";
import { spendBlockedReason } from "@/lib/policy/budget";
import { guarded } from "@/lib/auth/guard";

const PostSchema = z.object({
  message: z.string().trim().min(1, "Message is required").max(4000),
  mode: z.enum(["chat", "delegate"]).default("chat"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  target_bot_id: z.string().trim().max(60).optional(),
  attached_context: z.string().trim().max(8000).optional(),
  run_now: z.boolean().default(true),
  stream: z.boolean().default(false),
});

async function handleGet(_request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const supabase = getSupabase();
  const [messagesRes, tasksRes] = await Promise.all([
    supabase
      .from("agent_messages")
      .select("id, role, content, task_id, priority, metadata, created_at")
      .eq("business_id", business.id)
      .eq("agent_key", resolved.agentKey)
      // Newest 60, put back in time order below.
      .order("created_at", { ascending: false })
      .limit(60),
    resolved.botId
      ? supabase
          .from("tasks")
          .select("id, description, status, priority, bot_id, created_at, objectives!inner(business_id)")
          .eq("objectives.business_id", business.id)
          .eq("agent", resolved.agent)
          .eq("bot_id", resolved.botId)
          .order("created_at", { ascending: false })
          .limit(10)
      : resolved.agent === "ceo"
        ? supabase
            .from("tasks")
            .select("id, agent, description, status, priority, bot_id, created_at, objectives!inner(business_id)")
            .eq("objectives.business_id", business.id)
            .order("created_at", { ascending: false })
            .limit(10)
        : supabase
            .from("tasks")
            .select("id, description, status, priority, bot_id, created_at, objectives!inner(business_id)")
            .eq("objectives.business_id", business.id)
            .eq("agent", resolved.agent)
            .order("created_at", { ascending: false })
            .limit(10),
  ]);

  const missingTable = Boolean(messagesRes.error && /agent_messages|schema cache/i.test(messagesRes.error.message));
  const { session: activeSession } = await getOrCreateActiveSession(
    business.id,
    resolved.agentKey,
    missingTable,
  );

  return NextResponse.json({
    agent: resolved,
    messages: missingTable ? getLocalMessages(business.id, resolved.agentKey) : [...(messagesRes.data ?? [])].reverse(),
    tasks: tasksRes.data ?? [],
    activeSession: {
      id: activeSession.id,
      session_number: activeSession.session_number,
      turn_count: activeSession.turn_count,
      estimated_tokens: activeSession.estimated_tokens,
      has_compacted_memory: Boolean(activeSession.compacted_summary),
    },
  });
}

async function handlePost(request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const parsed = PostSchema.safeParse(await readJsonObject(request));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid chat payload" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const supabase = getSupabase();
  const { message, mode, priority, target_bot_id: targetBotId, attached_context: attachedContext, run_now: runNow, stream } = parsed.data;

  // Check if agent_messages table exists & get/rotate active session for chat mode
  const modelCfg = await resolveAgentModelConfig(business.id, resolved.agentKey);
  const { data: probeErrCheck, error: probeErr } = await supabase
    .from("agent_messages")
    .select("id")
    .limit(1);
  void probeErrCheck;
  const missingChatTable = Boolean(probeErr && /agent_messages|schema cache/i.test(probeErr.message));

  const sessionInit = await getOrCreateActiveSession(business.id, resolved.agentKey, missingChatTable);
  let activeSession = sessionInit.session;
  const usingLocalSession = sessionInit.usingLocal;

  if (mode === "chat" && shouldRotateSession(activeSession, estimateTokens(message))) {
    activeSession = await rotateSession({
      businessId: business.id,
      agentKey: resolved.agentKey,
      expiringSession: activeSession,
      modelCfg,
      usingLocal: usingLocalSession,
    });
  }

  let { data: insertedUserMsg, error: userErr } = missingChatTable
    ? { data: null, error: null }
    : await supabase
        .from("agent_messages")
        .insert({
          business_id: business.id,
          agent_key: resolved.agentKey,
          session_id: activeSession.id,
          role: "user",
          content: message,
          priority: mode === "delegate" ? priority : null,
          metadata: { mode, ...(targetBotId ? { target_bot_id: targetBotId } : {}) },
        })
        .select()
        .single();
  if (userErr && /session_id|schema cache/i.test(userErr.message)) {
    const retry = await supabase
      .from("agent_messages")
      .insert({
        business_id: business.id,
        agent_key: resolved.agentKey,
        role: "user",
        content: message,
        priority: mode === "delegate" ? priority : null,
        metadata: { mode, ...(targetBotId ? { target_bot_id: targetBotId } : {}) },
      })
      .select()
      .single();
    insertedUserMsg = retry.data;
    userErr = retry.error;
  }
  if (userErr) return NextResponse.json({ error: userErr.message }, { status: 500 });

  const userMsg = insertedUserMsg ?? {
    id: `local-user-${Date.now()}`,
    role: "user" as const,
    content: message,
    session_id: activeSession.id,
    priority: mode === "delegate" ? priority : null,
    created_at: new Date().toISOString(),
  };
  if (missingChatTable) {
    appendLocalMessage(business.id, resolved.agentKey, userMsg);
  }

  // undefined (column left out of the insert) when the session_id migration is not applied.
  const userSessionId = (insertedUserMsg as { session_id?: string | null } | null)?.session_id ?? undefined;

  if (mode === "delegate") {
    if (business.status === "paused") {
      return NextResponse.json({ error: "Business is paused — resume it before delegating tasks." }, { status: 400 });
    }
    const blocked = await spendBlockedReason(business.id, resolved.agent, resolved.botId ?? undefined);
    if (blocked) return NextResponse.json({ error: blocked }, { status: 402 });

    // The CEO turns the request into a goal and a plan. Work given to the CFO, COO or Chief of
    // Staff goes the same way: they advise and have no tools, so the CEO picks the department.
    if (EXECUTIVE_ROSTER.some((e) => e.id === resolved.agent)) {
      const { data: objective, error: objErr } = await supabase
        .from("objectives")
        .insert({
          business_id: business.id,
          text: message,
          // The founder named no number here, so none is made up.
          target_metric: "n/a",
          target_value: 0,
          kind: "goal",
        })
        .select()
        .single();
      if (objErr || !objective) {
        return NextResponse.json({ error: objErr?.message ?? "Failed to create objective" }, { status: 500 });
      }

      let tasks: Awaited<ReturnType<typeof planForObjective>>;
      try {
        tasks = await planForObjective(objective.id);
      } catch (err) {
        // Same as /api/objectives: no dead goal left behind.
        await supabase.from("objectives").delete().eq("id", objective.id);
        return NextResponse.json({ error: `The CEO could not plan this: ${(err as Error).message}` }, { status: 502 });
      }
      if (priority === "critical" || priority === "high") {
        await supabase
          .from("tasks")
          .update({ priority })
          .in("id", tasks.map((t) => t.id));
      }

      if (runNow && tasks.length > 0) {
        await enqueue({ kind: "objective", objectiveId: objective.id, taskIds: tasks.map((t) => t.id) });
      }

      const { data: assistantMsg } = await supabase
        .from("agent_messages")
        .insert({
          business_id: business.id,
          agent_key: resolved.agentKey,
          // Same session as the founder's message, so the reply shows in that chat's history.
          session_id: userSessionId,
          role: "assistant",
          task_id: tasks[0]?.id ?? null,
          priority,
          content: `Planned ${tasks.length} ${priority.toUpperCase()} priority task(s) for "${message}"${runNow ? " and started execution." : " (queued)."}`,
          metadata: { objective_id: objective.id, task_ids: tasks.map((t) => t.id) },
        })
        .select()
        .single();

      return NextResponse.json({ userMessage: userMsg, assistantMessage: assistantMsg, tasks });
    }

    // Marketing Head / Individual Bot / Department delegation
    const effectiveAgent = resolved.agent;
    // A target bot only applies to Marketing, and only if it is a real bot.
    const requestedBot = resolved.botId || targetBotId || null;
    const effectiveBotId =
      effectiveAgent === "marketing" && requestedBot && MARKETING_BOTS.some((b) => b.id === requestedBot) ? requestedBot : null;
    const objectiveId = await getOrCreateDirectObjective(business.id);

    let { data: task, error: taskErr } = await supabase
      .from("tasks")
      .insert({
        objective_id: objectiveId,
        agent: effectiveAgent,
        bot_id: effectiveBotId,
        delegated_by: resolved.agent === "marketing" ? "marketing_head" : "founder",
        description: message,
        priority,
        status: "queued",
      })
      .select()
      .single();

    // Fallback if remote Supabase hasn't applied 20261211000000 (bot_id / delegated_by / priority columns)
    if (taskErr && /bot_id|delegated_by|priority|schema cache/i.test(taskErr.message)) {
      const tag = `[priority:${priority}]${effectiveBotId ? ` [bot:${effectiveBotId}]` : ""}`;
      const retry = await supabase
        .from("tasks")
        .insert({
          objective_id: objectiveId,
          agent: effectiveAgent,
          description: `${tag} ${message}`,
          status: "queued",
        })
        .select()
        .single();
      task = retry.data;
      taskErr = retry.error;
    }

    if (taskErr || !task) {
      return NextResponse.json({ error: taskErr?.message ?? "Failed to create task" }, { status: 500 });
    }

    if (runNow) {
      try {
        await enqueue({ kind: "task", taskId: task.id });
      } catch (wfErr) {
        console.warn("[chat delegate] workflow start error:", wfErr);
      }
    }

    const targetLabel = effectiveBotId ? `→ ${effectiveBotId}` : "";
    const { data: insertedAssistantMsg } = await supabase
      .from("agent_messages")
      .insert({
        business_id: business.id,
        agent_key: resolved.agentKey,
        session_id: userSessionId,
        role: "assistant",
        task_id: task.id,
        priority,
        content: `Accepted [${priority.toUpperCase()}] task ${targetLabel}: "${message}"${runNow ? " — running now." : " — queued."}`,
        metadata: { task_id: task.id, bot_id: effectiveBotId },
      })
      .select()
      .single();

    const assistantMsg = insertedAssistantMsg ?? {
      id: `local-assistant-${Date.now()}`,
      role: "assistant" as const,
      content: `Accepted [${priority.toUpperCase()}] task ${targetLabel}: "${message}"${runNow ? " — running now." : " — queued."}`,
      task_id: task.id,
      priority,
      created_at: new Date().toISOString(),
    };
    if (missingChatTable) {
      appendLocalMessage(business.id, resolved.agentKey, assistantMsg);
    }

    return NextResponse.json({ userMessage: userMsg, assistantMessage: assistantMsg, task });
  }

  // Standard 1-on-1 Chat mode with Prompt Caching + Session Rotation
  const blocked = await spendBlockedReason(business.id, resolved.agent, resolved.botId ?? undefined);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 402 });

  const priorTurns = withoutToolRefusals(
    await loadSessionTurns(business.id, resolved.agentKey, activeSession, usingLocalSession),
  );
  const turnsForModel =
    priorTurns.length > 0 && priorTurns[priorTurns.length - 1].role === "user" && priorTurns[priorTurns.length - 1].content === message
      ? priorTurns
      : [...priorTurns, { role: "user" as const, content: message }];

  // Knowledge pack is stable per corpus version, so it lives in the cacheable static part;
  // per-message retrieval goes into the dynamic context below.
  const knowledgeScope = {
    businessId: business.id,
    agentKey: resolved.agentKey,
    department: resolved.agent === "ceo" ? null : resolved.agent,
  };
  const [pack, retrieved, situation] = await Promise.all([
    knowledgePack(knowledgeScope).catch(() => ""),
    retrieveKnowledge({ ...knowledgeScope, query: message }).catch((err: Error) => {
      console.warn("[knowledge] chat retrieval failed:", err.message);
      return null;
    }),
    resolved.agent === "ceo" ? companySituation(business.id) : null,
  ]);
  const staticSystem = `${resolved.systemPrompt}\nCompany: ${business.name} (${business.type}). Goal: ${business.goal}.${pack ? `\n\n${pack}` : ""}`;
  let liveResearchContext = "";

  // Auto-run compliant live web search & website crawling when chatting with Intelligence Bot
  if (resolved.botId === "intel") {
    const urlsInMsg = (message.match(/https?:\/\/[^\s)>\]"']+/gi) ?? []).filter((u) => isPublicHttpsUrl(u)).slice(0, 2);
    // Search for any real question; skip only small talk ("hi", "thanks", "ok") and messages that are just URLs to crawl.
    const textOnly = message.replace(/https?:\/\/\S+/gi, " ").trim();
    const smallTalk = /^(hi|hey|hello|thanks|thank you|thx|ok|okay|cool|great|nice|bye|good (morning|evening|night))[\s!.?]*$/i.test(textOnly);
    const wantsSearch =
      !smallTalk &&
      (/\b(research|search|find|competitor|market|crawl|analy[sz]e|latest|trend|compare|news|tweet|post|price|pricing|who|what|when|where|which|how|current|recent|today)\b/i.test(
        textOnly,
      ) ||
        textOnly.split(/\s+/).filter(Boolean).length >= 3);

    // Crawl any URLs in the message and research the question at the same time.
    const [crawls, research] = await Promise.all([
      Promise.all(urlsInMsg.map((u) => crawlWebsite({ url: u, maxPages: 3, maxDepth: 1 }).catch(() => null))),
      wantsSearch ? researchForChat(message, { skipUrls: urlsInMsg }).catch(() => null) : Promise.resolve(null),
    ]);
    const blocks: string[] = [];
    for (const c of crawls) {
      if (!c) continue;
      for (const p of c.pages) {
        blocks.push(
          p.status === "ok"
            ? `[CRAWLED PAGE: ${p.url}]\nTitle: ${p.title}\nHeadings: ${(p.headings ?? []).join(" | ")}\nExcerpt: ${(p.text_excerpt ?? "").slice(0, 1200)}`
            : `[CRAWL STATUS: ${p.url}] -> ${p.status} (${p.error ?? ""})`,
        );
      }
    }
    if (wantsSearch) {
      blocks.push(
        research?.context ??
          "[LIVE WEB SEARCH — already run just now for the founder's message, but it failed. Say so; do not invent an answer.]",
      );
    }
    if (blocks.length > 0) {
      liveResearchContext = blocks.join("\n\n");
    }
  }

  // Include attached doc/media context + top available documents/deliverables so every agent can interact with them
  const assetBlocks: string[] = [];
  if (situation) assetBlocks.push(`[COMPANY RIGHT NOW]\n${situation}`);
  if (attachedContext) {
    assetBlocks.push(`[ATTACHED ASSET CONTEXT]\n${attachedContext}`);
  }
  const { data: recentDocs } = await supabase.from("documents").select("id, title").eq("business_id", business.id).order("updated_at", { ascending: false }).limit(4);
  const deliverables = [
    ...listDeliverables().filter((f) => f.format === "md").slice(0, 4).map((f) => ({ name: f.filename, url: f.download_url })),
    ...(recentDocs ?? []).map((d) => ({ name: String(d.title), url: `/api/marketing/deliverables?document=${d.id}` })),
  ];
  if (retrieved?.contextText) {
    assetBlocks.push(`[KNOWLEDGE BASE — passages relevant to this message; cite the ones you use as [n]]\n${retrieved.contextText}`);
  }
  if (deliverables.length) {
    assetBlocks.push(
      `[STORED DOCUMENTS — all Markdown. When the founder asks for one, give only its link. Only if they name Word or HTML, give that one link instead, with &as=word or &as=html added.]\n` +
        deliverables.map((f) => `- [${f.name}](${f.url})`).join("\n"),
    );
  }

  const memoryBlock = formatCompactedMemory(activeSession.compacted_summary);
  // Today's date sits in the per-message context (not the cached system prompt) so "latest" and
  // "this week" are judged against the real date.
  const todayLine = `[TODAY] ${new Date().toUTCString().slice(0, 16)} (UTC)`;
  const dynamicContext = [todayLine, memoryBlock, liveResearchContext, ...assetBlocks].filter(Boolean).join("\n\n");
  const promptPayload: PromptPayload = {
    staticSystem,
    dynamicContext,
    messages: turnsForModel,
  };

  let lastReportedTokens = 0;
  const recordUsage = async (costUsd: number, usage: Record<string, unknown>) => {
    const total = Number(usage.total_tokens ?? 0) || 0;
    if (total > 0) lastReportedTokens = total;
    await supabase.from("events").insert({
      business_id: business.id,
      agent: resolved.agent,
      type: "llm_call",
      payload: {
        cost_usd: costUsd,
        ...usage,
        session_id: activeSession.id,
        session_number: activeSession.session_number,
        purpose: "agent_chat",
        ...(resolved.botId ? { bot_id: resolved.botId } : {}),
      },
    });
  };

  const finalizeAssistantTurn = async (rawReply: string) => {
    const reply = normalizeChatReply(rawReply);
    const { data: insertedAssistantMsg } = missingChatTable
      ? { data: null }
      : await supabase
          .from("agent_messages")
          .insert({
            business_id: business.id,
            agent_key: resolved.agentKey,
            session_id: activeSession.id,
            role: "assistant",
            content: reply,
          })
          .select()
          .single();
    const assistantMsg = insertedAssistantMsg ?? {
      id: `local-assistant-${Date.now()}`,
      role: "assistant" as const,
      content: reply,
      session_id: activeSession.id,
      created_at: new Date().toISOString(),
    };
    if (missingChatTable) {
      appendLocalMessage(business.id, resolved.agentKey, assistantMsg);
    }

    let nextSession = await recordSessionTurn({
      businessId: business.id,
      agentKey: resolved.agentKey,
      session: activeSession,
      userText: message,
      assistantText: reply,
      reportedTotalTokens: lastReportedTokens,
      usingLocal: usingLocalSession,
    });

    if (shouldRotateSession(nextSession, 0)) {
      nextSession = await rotateSession({
        businessId: business.id,
        agentKey: resolved.agentKey,
        expiringSession: nextSession,
        modelCfg,
        usingLocal: usingLocalSession,
      });
    }

    return {
      assistantMsg,
      sessionMeta: {
        id: nextSession.id,
        session_number: nextSession.session_number,
        turn_count: nextSession.turn_count,
        estimated_tokens: nextSession.estimated_tokens,
        has_compacted_memory: Boolean(nextSession.compacted_summary),
      },
    };
  };

  // The founder's turn stays (loadSessionTurns drops it from model history since no reply
  // follows); flag it and log the failure so it is visible.
  const recordChatFailure = async (err: unknown) => {
    const reason = err instanceof Error ? err.message : "Agent model call failed";
    if (insertedUserMsg?.id) {
      await supabase
        .from("agent_messages")
        .update({ metadata: { ...(insertedUserMsg.metadata ?? {}), failed: true, error: reason.slice(0, 300) } })
        .eq("id", insertedUserMsg.id);
    }
    await supabase.from("events").insert({
      business_id: business.id,
      agent: resolved.agent,
      type: "agent_error",
      payload: { ok: false, reason, purpose: "agent_chat", ...(resolved.botId ? { bot_id: resolved.botId } : {}) },
    });
    return reason;
  };

  if (stream) {
    const encoder = new TextEncoder();
    const sse = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        send("user", { userMessage: userMsg });
        try {
          const { text: reply } = await streamPayloadForAgent(
            modelCfg,
            promptPayload,
            (delta) => send("delta", { text: delta }),
            recordUsage,
          );
          const { assistantMsg, sessionMeta } = await finalizeAssistantTurn(reply);
          send("done", { userMessage: userMsg, assistantMessage: assistantMsg, activeSession: sessionMeta });
        } catch (err) {
          send("error", { error: await recordChatFailure(err) });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(sse, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  let reply: string;
  try {
    const combinedPrompt = [
      dynamicContext ?? "",
      ...turnsForModel.map((t) => `${t.role === "user" ? "Founder" : resolved.displayName}: ${t.content}`),
    ]
      .filter(Boolean)
      .join("\n\n");
    reply = await generateTextForAgent(modelCfg, staticSystem, combinedPrompt, recordUsage);
  } catch (err) {
    return NextResponse.json({ error: await recordChatFailure(err) }, { status: 500 });
  }

  const { assistantMsg, sessionMeta } = await finalizeAssistantTurn(reply);
  return NextResponse.json({
    userMessage: userMsg,
    assistantMessage: assistantMsg,
    activeSession: sessionMeta,
  });
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);

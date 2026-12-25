import type { ZodType } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { checkPolicy } from "@/lib/policy/check";
import { companyBrief, parseProfile } from "@/lib/company/profile";
import { type UsageCallback } from "@/lib/agents/claude-cli";
import { generateJsonForAgent, resolveAgentModelConfig, type ResolvedAgentModel } from "@/lib/agents/llm-adapter";
import { evaluateTask } from "@/lib/agents/evaluator";
import { afterRunEffects } from "@/lib/agents/after-run";
import { spendBlockedReason } from "@/lib/policy/budget";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { knowledgePack } from "@/lib/knowledge/cag";
import { notify } from "@/lib/notify";
import { supervisorOf, teamFor } from "@/lib/team";
import { actionSchema } from "@/lib/agents/schemas";
import { DEPARTMENT_IDS, departmentDef, type ToolFn } from "@/lib/agents/registry";
import { PUBLIC_TOOLS, REPORT_ONLY_TOOLS } from "@/lib/policy/scopes";
import { signOffContext } from "@/lib/policy/expert-review";
import { signOffProblem } from "@/lib/policy/sign-off";
import { MARKETING_BOTS, botForTool } from "@/lib/marketing/bots";
import { connectedSite, sentPostFrom } from "@/lib/connectors/article-site";
import { publishableText } from "@/lib/marketing/publishable";
import { botSkill } from "@/lib/marketing/bot-skills";
import { mcpToolsFor, runMcpTool, type AgentMcpTool } from "@/lib/mcp/agent-tools";
import { parseMcpToolName } from "@/lib/mcp/names";

type DeptAction = { tool: string; params: Record<string, unknown>; reasoning: string };


type DeptConfig = {
  role: string;
  toolNames: readonly string[];
  paramsHelp: string;
  // One "<tool> needs <params>." line per tool, so a bot's subset can be re-joined.
  toolHelp: Record<string, string>;
  schema: ZodType<DeptAction>;
  tools: Record<string, ToolFn>;
  customerFacing: boolean;
};

const ACTION_SHAPE = '{"tool": string, "params": object, "reasoning": string}';

async function lessonsTextFor(agent: string) {
  const { data: lessons } = await getSupabase()
    .from("lessons")
    .select("text, confidence")
    .eq("agent", agent)
    // model-written ("distilled") lessons before templated ones, then by confidence
    .order("source", { ascending: true })
    .order("confidence", { ascending: false })
    .limit(3);
  if (!lessons?.length) return "none yet";
  return lessons.map((l) => `- ${l.text} (confidence ${l.confidence})`).join("\n");
}

// One agent per department (STEVE_PLAN.md 5.2), built from lib/agents/registry.ts.
// Each differs only by its role, the tools it may call (and their param shapes)
// and its tool implementations. Everything else is the shared flow below.
export const DEPARTMENTS: Record<string, DeptConfig> = Object.fromEntries(
  DEPARTMENT_IDS.map((id) => {
    const def = departmentDef(id);
    const toolNames = Object.keys(def.tools) as [string, ...string[]];
    const toolHelp = Object.fromEntries(toolNames.map((t) => [t, `${t} needs ${def.tools[t].params}.`]));
    return [
      id,
      {
        role: def.role,
        toolNames,
        paramsHelp: toolNames.map((t) => toolHelp[t]).join(" "),
        toolHelp,
        schema: actionSchema(toolNames),
        tools: Object.fromEntries(toolNames.map((t) => [t, def.tools[t].run])),
        customerFacing: def.customerFacing ?? false,
      },
    ];
  }),
);

// The department plus, for this run only, the tools of the business's connected
// MCP servers assigned to it (lib/mcp). Blocked tools stay out of the agent's
// list but stay in `mcp`, so the policy still denies one a stale plan names.
export async function deptWithMcp(agent: string, businessId: string) {
  const base = DEPARTMENTS[agent];
  if (!base) throw new Error(`no department agent for '${agent}'`);
  const mcp = await mcpToolsFor(businessId, agent);
  const usable = [...mcp.values()].filter((t) => t.permission !== "blocked");
  if (!usable.length) return { dept: base, mcp };
  const toolNames = [...base.toolNames, ...usable.map((t) => t.name)] as [string, ...string[]];
  const toolHelp = {
    ...base.toolHelp,
    ...Object.fromEntries(usable.map((t) => [t.name, `${t.name} (${t.description || "connected tool"}) needs ${t.params}.`])),
  };
  const dept: DeptConfig = {
    ...base,
    toolNames,
    toolHelp,
    paramsHelp: toolNames.map((t) => toolHelp[t]).join(" "),
    schema: actionSchema(toolNames),
    tools: {
      ...base.tools,
      ...Object.fromEntries(
        usable.map((t): [string, ToolFn] => [t.name, (params, ctx) => runMcpTool(t, params, ctx!, agent)]),
      ),
    },
  };
  return { dept, mcp };
}

type BotScope = { enabled: boolean; allowed: string[]; approval: string[]; blocked: string[] };

// What a marketing sub-bot may do for this business: its saved settings, or its
// defaults when none are saved. Empty saved lists mean "use the defaults".
export async function botScopeFor(businessId: string, botId: string): Promise<BotScope | null> {
  const def = MARKETING_BOTS.find((b) => b.id === botId);
  if (!def) return null;
  const { data: cfg } = await getSupabase()
    .from("marketing_bot_configs")
    .select("enabled, allowed_tools, approval_tools, blocked_tools")
    .eq("business_id", businessId)
    .eq("bot_id", botId)
    .maybeSingle();
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const allowed = list(cfg?.allowed_tools);
  return {
    enabled: cfg?.enabled ?? true,
    allowed: allowed.length ? allowed : def.defaultTools,
    approval: list(cfg?.approval_tools),
    blocked: list(cfg?.blocked_tools),
  };
}

// Narrows the department to the tools one bot owns (plus connected MCP tools,
// which carry their own permissions), so an Intelligence task can't publish.
export function scopeDeptToBot(dept: DeptConfig, scope: BotScope, mcpNames: Set<string>): DeptConfig {
  const allowed = new Set(scope.allowed);
  const toolNames = dept.toolNames.filter((t) => (allowed.has(t) || mcpNames.has(t)) && !scope.blocked.includes(t));
  if (toolNames.length === 0) throw new Error("this bot has no usable tools: check its allowed and blocked tools in Bot Settings");
  const names = toolNames as [string, ...string[]];
  return {
    ...dept,
    toolNames: names,
    paramsHelp: names.map((t) => dept.toolHelp[t]).join(" "),
    schema: actionSchema(names),
    tools: Object.fromEntries(names.map((t) => [t, dept.tools[t]])),
  };
}

// After a marketing tool finishes: the bot reports to Marketing Head, Marketing
// Head reports to the CEO, and the bot hands off to its next teammate.
async function reportMarketingCompletion(
  businessId: string,
  taskId: string,
  fromBot: string | null,
  tool: string,
  toolResult: Awaited<ReturnType<ToolFn>>,
) {
  const supabase = getSupabase();
  // A tool no bot owns (e.g. a connected MCP tool) was Marketing Head's own work.
  if (fromBot) await supabase.from("marketing_handoffs").insert({
    business_id: businessId,
    task_id: taskId,
    from_bot: fromBot,
    to_bot: "marketing_head",
    summary: `Reported to Marketing Head: ${toolResult.summary}`,
    status: "completed",
  });
  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: "marketing",
    type: "department_report_to_ceo",
    payload: { from_department: "marketing", bot_id: fromBot, tool, summary: toolResult.summary, data: toolResult.data },
  });
  if (!fromBot) return;
  const [{ data: deptCfg }, { data: botCfg }] = await Promise.all([
    supabase.from("marketing_department_settings").select("auto_handoff").eq("business_id", businessId).maybeSingle(),
    supabase.from("marketing_bot_configs").select("handoff_targets").eq("business_id", businessId).eq("bot_id", fromBot).maybeSingle(),
  ]);
  if (!(deptCfg?.auto_handoff ?? true)) return;
  const saved = Array.isArray(botCfg?.handoff_targets) ? (botCfg.handoff_targets as string[]) : [];
  const targets = saved.length ? saved : (MARKETING_BOTS.find((b) => b.id === fromBot)?.defaultHandoffTargets ?? []);
  if (targets.length > 0) {
    await supabase.from("marketing_handoffs").insert({
      business_id: businessId,
      task_id: taskId,
      from_bot: fromBot,
      to_bot: targets[0],
      summary: toolResult.summary,
      status: "completed",
    });
  }
}

function chooseAction(
  dept: DeptConfig,
  taskDescription: string,
  lessonsText: string,
  companyText: string,
  knowledge: string,
  onUsage: UsageCallback,
  modelCfg: ResolvedAgentModel | null = null,
) {
  return generateJsonForAgent(
    modelCfg,
    dept.schema,
    `${dept.role} You may only call one of these tools: ${dept.toolNames.join(", ")}. ${dept.paramsHelp}\n` +
      "If the task names one of these tools, call that tool (with {} when it can work from saved research) rather than a different one.\n\n" +
      `The company you work for:\n${companyText}\n\n` +
      "Fit the action to this company's product, customers and brand voice, and never cross its red lines.\n\n" +
      `Relevant company documents (follow them when they apply):\n${knowledge}\n\n` +
      `Lessons from past tasks:\n${lessonsText}\n\nJSON shape: ${ACTION_SHAPE}`,
    `Task: ${taskDescription}`,
    onUsage,
  );
}

// Flow B (STEVE_PLAN.md 2.3): task -> tool choice -> policy check -> tool -> event -> task result.
export async function runDeptTask(taskId: string) {
  const supabase = getSupabase();

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("*, objectives!inner(business_id)")
    .eq("id", taskId)
    .single();
  if (taskError || !task) throw new Error("task not found");
  if (task.status !== "queued") throw new Error(`task is ${task.status}, not queued`);
  // A person's task waits for them to mark it done; no agent runs it.
  if (task.agent === "human") return { status: "queued" as const, note: "waiting on a team member" };

  const dept = DEPARTMENTS[task.agent as string];
  if (!dept) throw new Error(`no department agent for '${task.agent}'`);

  const businessId = (task.objectives as { business_id: string }).business_id;

  // Kill switch + cost cap (STEVE_PLAN.md 2.8/7): checked before flipping the
  // task to "running" so it stays "queued" and simply resumes once the
  // business is unpaused or the next day's budget opens up.
  const { data: business } = await supabase
    .from("businesses")
    .select("name, type, goal, status, profile")
    .eq("id", businessId)
    .single();
  if (business?.status === "paused") {
    return { status: "queued" as const, note: "business is paused" };
  }
  // bot_id column, or the "[bot:intel]" tag older databases got in the description.
  const taggedBot = typeof task.description === "string" ? task.description.match(/\[bot:([a-z_]+)\]/)?.[1] : undefined;
  const taskBotId =
    task.agent === "marketing" ? (typeof task.bot_id === "string" && task.bot_id ? task.bot_id : (taggedBot ?? null)) : null;
  const blocked = await spendBlockedReason(businessId, task.agent, taskBotId ? `marketing:${taskBotId}` : undefined);
  if (blocked) {
    await supabase.from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent: task.agent,
      type: "budget_blocked",
      payload: { reason: blocked },
    });
    return { status: "queued" as const, note: blocked };
  }

  await supabase.from("tasks").update({ status: "running" }).eq("id", taskId);

  try {
    const lessonsText = await lessonsTextFor(task.agent);
    const profile = parseProfile(business?.profile);
    const companyText = business
      ? companyBrief(business, profile.ok ? profile.profile : {})
      : "No company profile available.";
    const botId = taskBotId;
    // Scoped retrieval for this task (dynamic) + the stable knowledge pack (static role text).
    const knowledgeScope = { businessId, agentKey: botId ? `marketing:${botId}` : task.agent, department: task.agent };
    const [retrieved, pack] = await Promise.all([
      retrieveKnowledge({ ...knowledgeScope, query: task.description }),
      knowledgePack(knowledgeScope),
    ]);
    if (retrieved.chunks.length) {
      await supabase.from("events").insert({
        business_id: businessId,
        task_id: taskId,
        agent: task.agent,
        type: "knowledge_used",
        payload: { documents: [...new Set(retrieved.chunks.map((c) => c.title))] },
      });
    }
    const knowledge = retrieved.contextText
      ? `${retrieved.contextText}
(Cite passages you rely on as [n].)`
      : "No matching company documents.";
    const { dept: fullDept, mcp } = await deptWithMcp(task.agent, businessId);
    let runDept = pack ? { ...fullDept, role: `${fullDept.role}\n\n${pack}` } : fullDept;
    let approvalTools: string[] = [];
    if (botId) {
      const scope = await botScopeFor(businessId, botId);
      if (!scope) throw new Error(`unknown marketing bot '${botId}'`);
      if (!scope.enabled) {
        await supabase.from("tasks").update({ status: "queued" }).eq("id", taskId);
        return { status: "queued" as const, note: `bot '${botId}' is paused` };
      }
      runDept = scopeDeptToBot(runDept, scope, new Set(mcp.keys()));
      const skill = botSkill(botId);
      if (skill) runDept = { ...runDept, role: `${runDept.role}\n\nYour skill file (follow its procedures and quality rules):\n${skill}` };
      approvalTools = scope.approval;
    }
    let effectiveDescription = task.description;
    if (botId && task.agent === "marketing") {
      const { data: botCfg } = await supabase
        .from("marketing_bot_configs")
        .select("display_name, title, system_prompt_override")
        .eq("business_id", businessId)
        .eq("bot_id", botId)
        .maybeSingle();
      const customNote = botCfg?.system_prompt_override?.trim();
      effectiveDescription = `[Assigned Bot: ${botCfg?.display_name ?? botId}${customNote ? ` | Instructions: ${customNote}` : ""}]\n${task.description}`;
    }
    if (botId === "publisher") {
      const { data: drafts } = await supabase
        .from("content_items")
        .select("id, kind, title, status, site_kind:seo->site_post->>kind, site:seo->site_post->>site, site_status:seo->site_post->>status")
        .eq("business_id", businessId)
        .in("kind", ["article", "social", "newsletter", "community_reply"])
        .or("status.in.(draft,in_review,approved),and(status.eq.published,seo->site_post.not.is.null)")
        .order("created_at", { ascending: false })
        .limit(20);
      effectiveDescription = `${effectiveDescription}\n\n${publishableText(drafts ?? [], connectedSite(process.env))}`;
    }
    const modelCfg = await resolveAgentModelConfig(businessId, botId ? `marketing:${botId}` : task.agent);
    const action = await chooseAction(runDept, effectiveDescription, lessonsText, companyText, knowledge, async (costUsd, usage) => {
      await supabase.from("events").insert({
        business_id: businessId,
        task_id: taskId,
        agent: task.agent,
        type: "llm_call",
        payload: { cost_usd: costUsd, ...usage, purpose: "choose_action", ...(botId ? { bot_id: botId } : {}) },
      });
    }, modelCfg);
    return await actOnChoice(task, businessId, runDept, mcp, action, approvalTools);
  } catch (err) {
    const result = { ok: false, reason: (err as Error).message };
    await supabase.from("tasks").update({ status: "failed", result }).eq("id", taskId);
    await supabase.from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent: task.agent,
      type: "agent_error",
      payload: result,
    });
    throw err;
  }
}

type RunningTask = { id: string; agent: string; description: string; predicted_effect: unknown; bot_id?: string | null };

// After a tool succeeds, straight away or once approved: score the outcome, then
// report marketing work upwards. See lib/agents/after-run.ts for what is skipped.
async function completeRun(task: RunningTask, businessId: string, tool: string, toolResult: Awaited<ReturnType<ToolFn>>) {
  const { simulateKpi, shareResult } = afterRunEffects(REPORT_ONLY_TOOLS.has(tool), toolResult.data);
  if (simulateKpi) await evaluateTask(businessId, task.id, task.agent, tool, task.predicted_effect);

  if (task.agent === "marketing" && shareResult) {
    const taggedBot = task.description.match(/\[bot:([a-z_]+)\]/)?.[1];
    const fromBot = (typeof task.bot_id === "string" && task.bot_id) || taggedBot || botForTool(tool);
    await reportMarketingCompletion(businessId, task.id, fromBot, tool, toolResult);
  }
}

// Everything after the model's choice: record it, check policy (with the MCP
// permission for a connected tool), then hold, deny or run it.
export async function actOnChoice(
  task: RunningTask,
  businessId: string,
  dept: DeptConfig,
  mcp: Map<string, AgentMcpTool>,
  action: DeptAction,
  approvalTools: string[] = [],
) {
  const supabase = getSupabase();
  const taskId = task.id;
  const mcpTool = mcp.get(action.tool);
  // Only this run's tools (built-in plus assigned MCP ones), even when called directly.
  // A blocked MCP tool is not offered but is still known, so the policy denies it below.
  const run = dept.tools[action.tool];
  if (!run && !mcpTool) throw new Error(`unknown tool '${action.tool}'`);
  const isPublic = PUBLIC_TOOLS.has(action.tool) || mcpTool?.publishes === true;

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "tool_chosen",
    payload: action,
  });

  const checked = await checkPolicy(
    businessId,
    task.agent,
    action.tool,
    action.params,
    taskId,
    mcpTool && { permission: mcpTool.permission, publishes: mcpTool.publishes },
  );
  // A bot's settings can require approval for a tool the rules would allow.
  const policy =
    checked.decision === "allow" && approvalTools.includes(action.tool)
      ? { ...checked, decision: "require_approval" as const, reason: "bot settings require approval for this tool" }
      : checked;

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "policy_decision",
    payload: policy,
  });

  if (policy.decision === "deny") {
    const result = { ok: false, reason: policy.reason };
    await supabase.from("tasks").update({ status: "failed", result }).eq("id", taskId);
    return { status: "failed" as const, result };
  }

  if (policy.decision === "require_approval") {
    await supabase.from("tasks").update({ status: "needs_approval" }).eq("id", taskId);
    const supervisor = supervisorOf(await teamFor(businessId), task.agent);
    // A regulated business's public draft goes to its expert reviewers to sign off.
    const review = isPublic ? await signOffContext(businessId) : null;
    const experts = review?.regulated ? review.experts.map((e) => e.name) : [];
    await notify({
      type: "approval_needed",
      title: `Approval needed: ${task.agent} wants to ${action.tool}`,
      detail:
        `${task.description}\nHeld by rule: ${policy.reason}. Approve or reject on the Overview page.` +
        (review?.regulated
          ? experts.length
            ? "\nThis is public content in a regulated field: an expert reviewer must sign off."
            : "\nThis is public content in a regulated field and no one is marked expert reviewer on the Team page yet."
          : ""),
      to: experts.length ? experts : supervisor?.name,
    });
    return { status: "needs_approval" as const };
  }

  if (!run) throw new Error(`unknown tool '${action.tool}'`);
  const toolResult = await run(action.params, { businessId, taskId });

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "tool_result",
    payload: toolResult,
  });

  await completeRun(task, businessId, action.tool, toolResult);

  await supabase.from("tasks").update({ status: "done", result: toolResult }).eq("id", taskId);
  return { status: "done" as const, result: toolResult };
}

// Before an approval runs a regulated business's public tool, the chosen expert
// reviewer's sign-off is stored on the draft (content_items.reviewed_by), where
// the publish tool checks it. Returns why the approval can't go ahead, or null.
export async function recordSignOff(taskId: string, reviewerId: string | null) {
  const supabase = getSupabase();
  const { data: task } = await supabase
    .from("tasks")
    .select("agent, status, objectives!inner(business_id)")
    .eq("id", taskId)
    .maybeSingle();
  // Missing or already decided tasks fail in resolveApproval, as they always have.
  if (!task || task.status !== "needs_approval") return null;
  const businessId = (task.objectives as unknown as { business_id: string }).business_id;

  const { data: chosenEvent } = await supabase
    .from("events")
    .select("payload")
    .eq("task_id", taskId)
    .eq("type", "tool_chosen")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const action = chosenEvent?.payload as DeptAction | undefined;
  const contentId = action?.params?.content_id;
  if (!action || !PUBLIC_TOOLS.has(action.tool) || typeof contentId !== "string") return null;

  const { regulated, experts } = await signOffContext(businessId);
  if (!regulated) return null;
  const problem = signOffProblem(regulated, reviewerId, experts.map((e) => e.id));
  if (problem) return problem;

  const { error } = await supabase
    .from("content_items")
    .update({ reviewed_by: reviewerId })
    .eq("id", contentId)
    .eq("business_id", businessId);
  if (error) return `could not save the sign-off: ${error.message}`;
  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "publish_gate",
    payload: {
      tool: action.tool,
      content_id: contentId,
      decision: "signed_off",
      reviewed_by: reviewerId,
      reviewer: experts.find((e) => e.id === reviewerId)?.name,
    },
  });
  return null;
}

// Resumes a paused task after a human decision (STEVE_PLAN.md Flow B step 3).
// Re-runs the already-chosen tool call recorded in `tool_chosen` rather than
// asking the agent to choose again, so an approval can't silently drift.
export async function resolveApproval(taskId: string, approved: boolean) {
  const supabase = getSupabase();

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("*, objectives!inner(business_id)")
    .eq("id", taskId)
    .single();
  if (taskError || !task) throw new Error("task not found");
  if (task.status !== "needs_approval") throw new Error(`task is ${task.status}, not needs_approval`);

  const businessId = (task.objectives as { business_id: string }).business_id;

  const { data: chosenEvent } = await supabase
    .from("events")
    .select("payload")
    .eq("task_id", taskId)
    .eq("type", "tool_chosen")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const action = chosenEvent?.payload as DeptAction | undefined;

  if (approved && !action) throw new Error("no recorded tool choice to approve");
  const loaded = approved ? await deptWithMcp(task.agent, businessId) : null;

  // Only one answer counts: a second click, or a second tab, finds the task already taken.
  const { data: claimed, error: claimError } = await supabase
    .from("tasks")
    .update({ status: "running" })
    .eq("id", taskId)
    .eq("status", "needs_approval")
    .select("id");
  if (claimError) throw new Error(`could not record the decision: ${claimError.message}`);
  if (!claimed?.length) throw new Error("this approval was already answered");

  // The founder's decision on a held draft is the content review.
  const contentId = action?.params?.content_id;
  if (typeof contentId === "string" && !parseMcpToolName(action!.tool)) {
    const { data: held } = await supabase.from("content_items").select("seo").eq("id", contentId).eq("business_id", businessId).maybeSingle();
    // Rejecting an update doesn't take a live article down.
    const rejected = sentPostFrom(held?.seo)?.status === "publish" ? "published" : "rejected";
    await supabase
      .from("content_items")
      .update({ status: approved ? "approved" : rejected })
      .eq("id", contentId)
      .eq("business_id", businessId);
  }

  if (!approved || !action || !loaded) {
    const result = { ok: false, reason: "rejected by human" };
    await supabase.from("tasks").update({ status: "failed", result }).eq("id", taskId);
    await supabase.from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent: task.agent,
      type: "approval_rejected",
      payload: result,
    });
    return { status: "failed" as const, result };
  }
  const { dept, mcp } = loaded;

  const fail = async (type: string, payload: Record<string, unknown>, reason: string) => {
    const result = { ok: false, reason };
    await supabase.from("tasks").update({ status: "failed", result }).eq("id", taskId);
    await supabase.from("events").insert({ business_id: businessId, task_id: taskId, agent: task.agent, type, payload });
    return { status: "failed" as const, result };
  };

  // An MCP tool blocked or disconnected since it was held does not run.
  if (parseMcpToolName(action.tool)) {
    const now = mcp.get(action.tool);
    if (!now || now.permission === "blocked") {
      const reason = now ? "MCP tool is blocked" : "MCP tool is no longer connected";
      return fail("policy_decision", { decision: "deny", reason }, reason);
    }
  }
  const run = dept.tools[action.tool];
  if (!run) return fail("agent_error", { reason: `unknown tool '${action.tool}'` }, `unknown tool '${action.tool}'`);

  let toolResult: Awaited<ReturnType<ToolFn>>;
  try {
    toolResult = await run(action.params, { businessId, taskId });
  } catch (err) {
    const reason = (err as Error).message;
    return fail("agent_error", { ok: false, reason }, reason);
  }

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "approval_approved",
    payload: { tool: action.tool },
  });
  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "tool_result",
    payload: toolResult,
  });

  await completeRun(task, businessId, action.tool, toolResult);

  await supabase.from("tasks").update({ status: "done", result: toolResult }).eq("id", taskId);
  return { status: "done" as const, result: toolResult };
}

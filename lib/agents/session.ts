import { randomUUID } from "node:crypto";
import { getSupabase } from "@/lib/supabase/server";
import { withoutOrphanUserTurns } from "@/lib/agents/chat-turns";
import {
  createLocalSession,
  getLocalActiveSession,
  getLocalSessionById,
  getLocalSessionMessages,
  updateLocalSession,
  type LocalChatSession,
} from "@/lib/agents/local-store";
import { generateJsonForAgent, type ChatTurn, type ResolvedAgentModel } from "@/lib/agents/llm-adapter";
import {
  CompactedSummarySchema,
  VERBATIM_CARRYOVER_TURNS,
  estimateTokens,
  extractiveFallbackSummary,
  formatCompactedMemory,
  shouldRotateSession,
  type CompactedSummary,
} from "@/lib/agents/session-math";

export type ActiveSession = LocalChatSession;

const DISTILL_SYSTEM = [
  "You are a memory compaction engine for an autonomous AI agent.",
  "Distill the expiring conversation session into a compact JSON handoff memory so a fresh session remembers every decision, key fact, active task, user preference, and next step without losing context.",
  "Merge and preserve still-relevant items from any prior_summary, update changed facts, and drop only superseded noise.",
].join("\n");

export async function getOrCreateActiveSession(
  businessId: string,
  agentKey: string,
  useLocalFallback: boolean,
): Promise<{ session: ActiveSession; usingLocal: boolean }> {
  if (!useLocalFallback) {
    try {
      const supabase = getSupabase();
      const { data: existing, error } = await supabase
        .from("agent_chat_sessions")
        .select("*")
        .eq("business_id", businessId)
        .eq("agent_key", agentKey)
        .in("status", ["active", "compacting"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && existing) {
        return { session: existing as ActiveSession, usingLocal: false };
      }

      if (!error) {
        const { data: created, error: insErr } = await supabase
          .from("agent_chat_sessions")
          .insert({
            business_id: businessId,
            agent_key: agentKey,
            session_number: 1,
            status: "active",
            turn_count: 0,
            estimated_tokens: 0,
          })
          .select("*")
          .single();
        if (!insErr && created) {
          return { session: created as ActiveSession, usingLocal: false };
        }
      }
    } catch {
      // fall back to local session store
    }
  }

  const localExisting = getLocalActiveSession(businessId, agentKey);
  if (localExisting) return { session: localExisting, usingLocal: true };

  const now = new Date().toISOString();
  const created = createLocalSession({
    id: randomUUID(),
    business_id: businessId,
    agent_key: agentKey,
    session_number: 1,
    parent_session_id: null,
    status: "active",
    turn_count: 0,
    estimated_tokens: 0,
    compacted_summary: null,
    compacted_at: null,
    created_at: now,
    updated_at: now,
  });
  return { session: created, usingLocal: true };
}

export async function loadSessionTurns(
  businessId: string,
  agentKey: string,
  session: ActiveSession,
  usingLocal: boolean,
): Promise<ChatTurn[]> {
  const maxCarryoverMsgs = VERBATIM_CARRYOVER_TURNS * 2;
  const toTurns = (rows: Array<{ role: string; content: string }>): ChatTurn[] =>
    withoutOrphanUserTurns(
      rows
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    );

  if (usingLocal) {
    const current = getLocalSessionMessages(businessId, agentKey, session.id);
    let carryover: Array<{ role: string; content: string }> = [];
    if (session.parent_session_id && current.length < maxCarryoverMsgs) {
      carryover = getLocalSessionMessages(businessId, agentKey, session.parent_session_id).slice(-maxCarryoverMsgs);
    }
    return toTurns([...carryover, ...current]);
  }

  const supabase = getSupabase();
  const { data: currentRows } = await supabase
    .from("agent_messages")
    .select("role, content")
    .eq("session_id", session.id)
    .order("created_at", { ascending: true })
    .limit(60);

  const current = currentRows ?? [];
  let carryover: Array<{ role: string; content: string }> = [];
  if (session.parent_session_id && current.length < maxCarryoverMsgs) {
    const { data: parentRows } = await supabase
      .from("agent_messages")
      .select("role, content")
      .eq("session_id", session.parent_session_id)
      .order("created_at", { ascending: false })
      .limit(maxCarryoverMsgs);
    carryover = (parentRows ?? []).reverse();
  }
  return toTurns([...carryover, ...current]);
}

export async function rotateSession(opts: {
  businessId: string;
  agentKey: string;
  expiringSession: ActiveSession;
  modelCfg: ResolvedAgentModel | null;
  usingLocal: boolean;
}): Promise<ActiveSession> {
  const { businessId, agentKey, expiringSession, modelCfg, usingLocal } = opts;

  let sessionMsgs: Array<{ role: string; content: string }> = [];
  if (usingLocal) {
    sessionMsgs = getLocalSessionMessages(businessId, agentKey, expiringSession.id);
    updateLocalSession(businessId, agentKey, expiringSession.id, { status: "compacting" });
  } else {
    const supabase = getSupabase();
    await supabase
      .from("agent_chat_sessions")
      .update({ status: "compacting", updated_at: new Date().toISOString() })
      .eq("id", expiringSession.id)
      .eq("status", "active");
    const { data } = await supabase
      .from("agent_messages")
      .select("role, content")
      .eq("session_id", expiringSession.id)
      .order("created_at", { ascending: true });
    sessionMsgs = data ?? [];
  }

  // Distill structured memory (chaining onto prior compacted_summary), with deterministic fallback
  let distilled: CompactedSummary;
  const priorDepth =
    expiringSession.compacted_summary &&
    typeof (expiringSession.compacted_summary as Partial<CompactedSummary>).rotation_depth === "number"
      ? ((expiringSession.compacted_summary as Partial<CompactedSummary>).rotation_depth as number)
      : 0;

  try {
    const transcript = sessionMsgs
      .map((m) => `${m.role === "user" ? "Founder" : "Agent"}: ${m.content}`)
      .join("\n");
    const parsed = await generateJsonForAgent(
      modelCfg,
      CompactedSummarySchema,
      DISTILL_SYSTEM,
      `prior_summary:\n${JSON.stringify(expiringSession.compacted_summary ?? null)}\n\nexpiring_session_transcript:\n${transcript}`,
    );
    distilled = {
      ...parsed,
      rotation_depth: priorDepth + 1,
      distilled_at: new Date().toISOString(),
      source_session_id: expiringSession.id,
    };
  } catch {
    distilled = extractiveFallbackSummary(expiringSession.compacted_summary, sessionMsgs, expiringSession.id);
  }

  const carryover = sessionMsgs.slice(-(VERBATIM_CARRYOVER_TURNS * 2));
  const seedTokens =
    estimateTokens(formatCompactedMemory(distilled)) +
    carryover.reduce((sum, m) => sum + estimateTokens(m.content), 0);

  const now = new Date().toISOString();

  if (usingLocal) {
    updateLocalSession(businessId, agentKey, expiringSession.id, {
      status: "compacted",
      compacted_summary: distilled as unknown as Record<string, unknown>,
      compacted_at: now,
    });
    return createLocalSession({
      id: randomUUID(),
      business_id: businessId,
      agent_key: agentKey,
      session_number: expiringSession.session_number + 1,
      parent_session_id: expiringSession.id,
      status: "active",
      turn_count: 0,
      estimated_tokens: seedTokens,
      compacted_summary: distilled as unknown as Record<string, unknown>,
      compacted_at: null,
      created_at: now,
      updated_at: now,
    });
  }

  const supabase = getSupabase();
  await supabase
    .from("agent_chat_sessions")
    .update({
      status: "compacted",
      compacted_summary: distilled,
      compacted_at: now,
      updated_at: now,
    })
    .eq("id", expiringSession.id);

  const { data: nextRow, error } = await supabase
    .from("agent_chat_sessions")
    .insert({
      business_id: businessId,
      agent_key: agentKey,
      session_number: expiringSession.session_number + 1,
      parent_session_id: expiringSession.id,
      status: "active",
      turn_count: 0,
      estimated_tokens: seedTokens,
      compacted_summary: distilled,
    })
    .select("*")
    .single();

  if (error || !nextRow) {
    const existing = getLocalSessionById(businessId, agentKey, expiringSession.id);
    return (
      existing ?? {
        ...expiringSession,
        id: randomUUID(),
        session_number: expiringSession.session_number + 1,
        parent_session_id: expiringSession.id,
        status: "active",
        turn_count: 0,
        estimated_tokens: seedTokens,
        compacted_summary: distilled as unknown as Record<string, unknown>,
      }
    );
  }
  return nextRow as ActiveSession;
}

export async function recordSessionTurn(opts: {
  businessId: string;
  agentKey: string;
  session: ActiveSession;
  userText: string;
  assistantText: string;
  reportedTotalTokens: number;
  usingLocal: boolean;
}): Promise<ActiveSession> {
  const nextTurnCount = opts.session.turn_count + 1;
  const fallbackDelta = estimateTokens(opts.userText) + estimateTokens(opts.assistantText);
  const nextTokens =
    opts.reportedTotalTokens > 0
      ? opts.reportedTotalTokens
      : opts.session.estimated_tokens + fallbackDelta;

  if (opts.usingLocal) {
    return (
      updateLocalSession(opts.businessId, opts.agentKey, opts.session.id, {
        turn_count: nextTurnCount,
        estimated_tokens: nextTokens,
      }) ?? { ...opts.session, turn_count: nextTurnCount, estimated_tokens: nextTokens }
    );
  }

  const supabase = getSupabase();
  const { data } = await supabase
    .from("agent_chat_sessions")
    .update({
      turn_count: nextTurnCount,
      estimated_tokens: nextTokens,
      updated_at: new Date().toISOString(),
    })
    .eq("id", opts.session.id)
    .select("*")
    .single();
  return (data as ActiveSession | null) ?? { ...opts.session, turn_count: nextTurnCount, estimated_tokens: nextTokens };
}

export { formatCompactedMemory, shouldRotateSession, estimateTokens };

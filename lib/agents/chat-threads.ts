import { getSupabase } from "@/lib/supabase/server";

// A chat thread is what the founder sees as one conversation in the history sidebar.
// Sessions rotate automatically when they grow too long (lib/agents/session.ts); each
// rotated session points at the one before it through parent_session_id, so a thread is
// one root session (no parent) plus every session chained after it. "New chat" starts a
// fresh root. Messages from before sessions existed (session_id null) form the
// read-only "legacy" thread.

export const LEGACY_THREAD_ID = "legacy";

type SessionRow = {
  id: string;
  session_number: number;
  parent_session_id: string | null;
  status: string;
  turn_count: number;
  created_at: string;
  updated_at: string;
};

export type ChatThread = {
  id: string;
  title: string;
  active: boolean;
  session_ids: string[];
  message_count: number;
  created_at: string;
  updated_at: string;
};

export type ThreadMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  task_id: string | null;
  priority: string | null;
  metadata: Record<string, unknown> | null;
  session_id: string | null;
  created_at: string;
};

const MESSAGE_COLUMNS = "id, role, content, task_id, priority, metadata, session_id, created_at";
const OPEN_STATUSES = ["active", "compacting"];

function titleFrom(text: string | undefined): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 60 ? `${clean.slice(0, 57)}...` : clean;
}

async function loadSessions(businessId: string, agentKey: string): Promise<SessionRow[] | null> {
  const { data, error } = await getSupabase()
    .from("agent_chat_sessions")
    .select("id, session_number, parent_session_id, status, turn_count, created_at, updated_at")
    .eq("business_id", businessId)
    .eq("agent_key", agentKey)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) return null;
  return (data ?? []) as SessionRow[];
}

function groupIntoThreads(sessions: SessionRow[]): Map<string, SessionRow[]> {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const rootOf = (s: SessionRow): string => {
    let cur = s;
    const seen = new Set<string>();
    while (cur.parent_session_id && byId.has(cur.parent_session_id) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parent_session_id)!;
    }
    return cur.id;
  };
  const threads = new Map<string, SessionRow[]>();
  for (const s of sessions) {
    const root = rootOf(s);
    const list = threads.get(root) ?? [];
    list.push(s);
    threads.set(root, list);
  }
  return threads;
}

/** Threads newest first, or null when the sessions table is not there (local fallback mode). */
export async function listChatThreads(businessId: string, agentKey: string): Promise<ChatThread[] | null> {
  const sessions = await loadSessions(businessId, agentKey);
  if (!sessions) return null;
  const supabase = getSupabase();
  const grouped = groupIntoThreads(sessions);
  const sessionIds = sessions.map((s) => s.id);

  const [{ data: rows }, { count: legacyCount }, { data: legacyLast }] = await Promise.all([
    sessionIds.length
      ? supabase
          .from("agent_messages")
          .select("session_id, role, content, created_at")
          .in("session_id", sessionIds)
          .order("created_at", { ascending: true })
          .limit(5000)
      : Promise.resolve({ data: [] as Array<{ session_id: string; role: string; content: string; created_at: string }> }),
    supabase
      .from("agent_messages")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .eq("agent_key", agentKey)
      .is("session_id", null),
    supabase
      .from("agent_messages")
      .select("content, created_at")
      .eq("business_id", businessId)
      .eq("agent_key", agentKey)
      .is("session_id", null)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const perSession = new Map<string, { count: number; firstUser?: string; last?: string }>();
  for (const r of rows ?? []) {
    const entry = perSession.get(r.session_id) ?? { count: 0 };
    entry.count += 1;
    if (!entry.firstUser && r.role === "user") entry.firstUser = r.content;
    entry.last = r.created_at;
    perSession.set(r.session_id, entry);
  }

  const threads: ChatThread[] = [];
  for (const [rootId, list] of grouped) {
    let count = 0;
    let firstUser: string | undefined;
    let updated = list[0].created_at;
    for (const s of list) {
      const e = perSession.get(s.id);
      count += e?.count ?? 0;
      if (!firstUser && e?.firstUser) firstUser = e.firstUser;
      for (const t of [s.updated_at, e?.last]) if (t && t > updated) updated = t;
    }
    threads.push({
      id: rootId,
      title: titleFrom(firstUser),
      active: list.some((s) => OPEN_STATUSES.includes(s.status)),
      session_ids: list.map((s) => s.id),
      message_count: count,
      created_at: list[0].created_at,
      updated_at: updated,
    });
  }

  if ((legacyCount ?? 0) > 0) {
    threads.push({
      id: LEGACY_THREAD_ID,
      title: "Earlier messages",
      active: false,
      session_ids: [],
      message_count: legacyCount ?? 0,
      created_at: legacyLast?.[0]?.created_at ?? new Date(0).toISOString(),
      updated_at: legacyLast?.[0]?.created_at ?? new Date(0).toISOString(),
    });
  }

  // An open thread with no messages yet is a fresh "New chat": keep it, it is where the next message goes.
  return threads.sort((a, b) => (a.active === b.active ? b.updated_at.localeCompare(a.updated_at) : a.active ? -1 : 1));
}

/** Newest `limit` messages of one thread, oldest first; "not_found" for an unknown thread. */
export async function loadThreadMessages(
  businessId: string,
  agentKey: string,
  threadId: string,
  limit = 200,
): Promise<ThreadMessage[] | null | "not_found"> {
  const supabase = getSupabase();
  let query = supabase
    .from("agent_messages")
    .select(MESSAGE_COLUMNS)
    .eq("business_id", businessId)
    .eq("agent_key", agentKey);
  if (threadId === LEGACY_THREAD_ID) {
    query = query.is("session_id", null);
  } else {
    const sessions = await loadSessions(businessId, agentKey);
    if (!sessions) return null;
    const ids = groupIntoThreads(sessions).get(threadId)?.map((s) => s.id);
    if (!ids?.length) return "not_found";
    query = query.in("session_id", ids);
  }
  const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);
  if (error) return null;
  return ((data ?? []) as ThreadMessage[]).reverse();
}

async function closeOpenSessions(businessId: string, agentKey: string, exceptId?: string) {
  let q = getSupabase()
    .from("agent_chat_sessions")
    .update({ status: "compacted", updated_at: new Date().toISOString() })
    .eq("business_id", businessId)
    .eq("agent_key", agentKey)
    .in("status", OPEN_STATUSES);
  if (exceptId) q = q.neq("id", exceptId);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

/** Close the open session and start an empty one with no parent. Reuses the open one when it is still empty. */
export async function startNewThread(businessId: string, agentKey: string): Promise<string> {
  const sessions = await loadSessions(businessId, agentKey);
  if (!sessions) throw new Error("Chat history needs migration 20261212000000_agent_chat_sessions.sql");
  const open = sessions.find((s) => OPEN_STATUSES.includes(s.status));
  if (open && !open.parent_session_id) {
    const { count } = await getSupabase()
      .from("agent_messages")
      .select("id", { count: "exact", head: true })
      .eq("session_id", open.id);
    if (!count) return open.id;
  }
  await closeOpenSessions(businessId, agentKey);
  const nextNumber = sessions.reduce((n, s) => Math.max(n, s.session_number), 0) + 1;
  const { data, error } = await getSupabase()
    .from("agent_chat_sessions")
    .insert({
      business_id: businessId,
      agent_key: agentKey,
      session_number: nextNumber,
      status: "active",
      turn_count: 0,
      estimated_tokens: 0,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "could not start a new chat");
  return data.id as string;
}

/** Make an older thread the one new messages go to: its latest session becomes the open one. */
export async function resumeThread(businessId: string, agentKey: string, threadId: string): Promise<string> {
  if (threadId === LEGACY_THREAD_ID) throw new Error("Earlier messages are read-only. Start a new chat instead.");
  const sessions = await loadSessions(businessId, agentKey);
  if (!sessions) throw new Error("Chat history needs migration 20261212000000_agent_chat_sessions.sql");
  const list = groupIntoThreads(sessions).get(threadId);
  if (!list?.length) throw new Error("chat not found");
  const latest = list[list.length - 1];
  if (OPEN_STATUSES.includes(latest.status)) return latest.id;
  await closeOpenSessions(businessId, agentKey, latest.id);
  const { error } = await getSupabase()
    .from("agent_chat_sessions")
    .update({ status: "active", updated_at: new Date().toISOString() })
    .eq("id", latest.id);
  if (error) throw new Error(error.message);
  return latest.id;
}

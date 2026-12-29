import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { resolveAgentChat } from "@/lib/agents/chat";
import { readJsonObject } from "@/lib/api/guards";
import { listChatThreads, loadThreadMessages, resumeThread, startNewThread } from "@/lib/agents/chat-threads";
import { guarded } from "@/lib/auth/guard";

// Chat history for one agent: the threads shown in the history sidebar, one thread's
// messages, and the "New chat" / "Continue this chat" actions.

async function handleGet(request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const threadId = new URL(request.url).searchParams.get("thread");
  if (threadId) {
    const messages = await loadThreadMessages(business.id, resolved.agentKey, threadId);
    if (!messages) return NextResponse.json({ error: "chat history is not available" }, { status: 503 });
    if (messages === "not_found") return NextResponse.json({ error: "chat thread not found" }, { status: 404 });
    return NextResponse.json({ messages });
  }

  const threads = await listChatThreads(business.id, resolved.agentKey);
  if (!threads) {
    return NextResponse.json({
      threads: [],
      warning: "Chat history needs migration 20261212000000_agent_chat_sessions.sql; showing the current chat only.",
    });
  }
  return NextResponse.json({ threads });
}

const PostSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new") }),
  z.object({ action: z.literal("resume"), thread_id: z.string().min(1) }),
]);

async function handlePost(request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const parsed = PostSchema.safeParse(await readJsonObject(request));
  if (!parsed.success) return NextResponse.json({ error: "action must be new or resume" }, { status: 400 });
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  try {
    const sessionId =
      parsed.data.action === "new"
        ? await startNewThread(business.id, resolved.agentKey)
        : await resumeThread(business.id, resolved.agentKey, parsed.data.thread_id);
    return NextResponse.json({ ok: true, session_id: sessionId });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 400 });
  }
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);

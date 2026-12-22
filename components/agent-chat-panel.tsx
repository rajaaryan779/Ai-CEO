"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Flag, ListTodo, Maximize2, MessageSquare, Minimize2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ATTACH_CONTEXT_EVENT, takePendingChatAttachment } from "@/components/chat-attach";

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  task_id?: string | null;
  priority?: string | null;
  created_at: string;
};

type Priority = "critical" | "high" | "medium" | "low";
type SessionMeta = {
  id: string;
  session_number: number;
  turn_count: number;
  estimated_tokens: number;
  has_compacted_memory: boolean;
};

const PRIORITY_STYLE: Record<Priority, string> = {
  critical: "border-red-500/60 bg-red-500/15 text-red-400",
  high: "border-amber-500/60 bg-amber-500/15 text-amber-300",
  medium: "border-sky-500/50 bg-sky-500/10 text-sky-300",
  low: "border-zinc-700 bg-zinc-800/60 text-zinc-400",
};

// Replies are plain text; only links to websites and to our stored documents become links.
const CHAT_LINK = /(\[[^\]]+\]\((?:https?:\/\/|\/api\/marketing\/deliverables\?)[^\s)]+\))/g;
const withLinks = (text: string) =>
  text.split(CHAT_LINK).map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^\s)]+)\)$/.exec(part);
    return link && i % 2 ? <a key={i} href={link[2]} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-primary">{link[1]}</a> : part;
  });

export function AgentChatPanel({
  agentKey,
  agentName,
  canDelegateToBots = false,
  botOptions = [],
  threadId,
  readOnlyNotice,
  onTurnComplete,
  variant = "card",
}: {
  agentKey: string;
  agentName: string;
  canDelegateToBots?: boolean;
  botOptions?: Array<{ id: string; name: string }>;
  /** Show this history thread instead of the agent's current chat. */
  threadId?: string;
  /** When set, the thread is shown read-only and this replaces the message box. */
  readOnlyNotice?: ReactNode;
  /** Called after a message and its reply are saved, so a history list can refresh. */
  onTurnComplete?: () => void;
  /** "full" fills its container (the Chat tab); "card" is the compact panel. */
  variant?: "card" | "full";
}) {
  const full = variant === "full";
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"chat" | "delegate">("chat");
  const [priority, setPriority] = useState<Priority>("medium");
  const [targetBotId, setTargetBotId] = useState<string>("");
  const [input, setInput] = useState("");
  const [attachedContext, setAttachedContext] = useState<{ label: string; content: string } | null>(() =>
    takePendingChatAttachment(),
  );
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string>("");
  const [waitingReply, setWaitingReply] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionMeta | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Loading starts true on mount; callers switch threads by remounting (key={threadId}).
    let active = true;
    const url = threadId
      ? `/api/agents/${encodeURIComponent(agentKey)}/sessions?thread=${encodeURIComponent(threadId)}`
      : `/api/agents/${encodeURIComponent(agentKey)}/chat`;
    fetch(url)
      .then((r) => r.json())
      .then((json: { messages?: ChatMessage[]; warning?: string; activeSession?: SessionMeta }) => {
        if (active && Array.isArray(json.messages)) {
          // The API can return the same row twice (e.g. a retried insert); keep the first copy.
          const seen = new Set<string>();
          setMessages(json.messages.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))));
        }
        if (active && json.warning) setWarning(json.warning);
        if (active && json.activeSession) setSessionMeta(json.activeSession);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agentKey, threadId]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ label: string; content: string }>).detail;
      if (detail?.label && detail?.content) {
        takePendingChatAttachment();
        setAttachedContext(detail);
      }
    };
    window.addEventListener(ATTACH_CONTEXT_EVENT, handler);
    return () => window.removeEventListener(ATTACH_CONTEXT_EVENT, handler);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, streamingText, waitingReply]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const optimisticId = `opt-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: optimisticId,
      role: "user",
      content: text,
      priority: mode === "delegate" ? priority : null,
      created_at: new Date().toISOString(),
    };

    // Immediately show the sent message in the chat window & clear the input
    setMessages((prev) => [...prev, optimisticUser]);
    setInput("");
    setSending(true);
    setWaitingReply(true);
    setStreamingText("");
    setError(null);

    try {
      const useStream = mode === "chat";
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode,
          priority,
          stream: useStream,
          ...(attachedContext ? { attached_context: attachedContext.content } : {}),
          ...(canDelegateToBots && mode === "delegate" && targetBotId ? { target_bot_id: targetBotId } : {}),
          run_now: true,
        }),
      });
      setAttachedContext(null);

      const contentType = res.headers.get("content-type") ?? "";
      if (useStream && res.ok && contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const raw of lines) {
            const line = raw.trim();
            if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              const dataStr = line.slice(5).trim();
              if (!dataStr) continue;
              const payload = JSON.parse(dataStr) as {
                text?: string;
                userMessage?: ChatMessage;
                assistantMessage?: ChatMessage;
                activeSession?: SessionMeta;
                error?: string;
              };
              if (currentEvent === "delta" && payload.text) {
                accumulated += payload.text;
                setStreamingText(accumulated);
              } else if (currentEvent === "done") {
                setMessages((prev) => {
                  const withoutOpt = prev.filter((m) => m.id !== optimisticId);
                  return [
                    ...withoutOpt,
                    ...(payload.userMessage ? [payload.userMessage] : [optimisticUser]),
                    ...(payload.assistantMessage ? [payload.assistantMessage] : []),
                  ];
                });
                if (payload.activeSession) setSessionMeta(payload.activeSession);
                setStreamingText("");
                setWaitingReply(false);
                onTurnComplete?.();
              } else if (currentEvent === "error") {
                setError(payload.error ?? "Agent stream failed");
                setWaitingReply(false);
              }
            }
          }
        }
        return;
      }

      const json = (await res.json().catch(() => ({}))) as {
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        warning?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Failed to send message");
        return;
      }
      if (json.warning) setWarning(json.warning);
      setMessages((prev) => {
        const withoutOpt = prev.filter((m) => m.id !== optimisticId);
        return [
          ...withoutOpt,
          ...(json.userMessage ? [json.userMessage] : [optimisticUser]),
          ...(json.assistantMessage ? [json.assistantMessage] : []),
        ];
      });
      onTurnComplete?.();
      if (mode === "delegate") router.refresh();
    } catch {
      setError("Network error while contacting agent");
    } finally {
      setSending(false);
      setWaitingReply(false);
      setStreamingText("");
    }
  }

  return (
    <Card
      className={
        expanded
          ? "fixed inset-4 z-50 flex flex-col border-border bg-card shadow-2xl"
          : full
            ? "flex h-full min-h-0 flex-col rounded-none border-0 bg-transparent shadow-none ring-0"
            : "border-border/80"
      }
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-primary" />
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">
            Chat &amp; Delegate — {agentName}
          </CardTitle>
          {sessionMeta && (
            <Badge variant="outline" className="font-mono text-[10px] text-muted-foreground">
              S{sessionMeta.session_number} · {(sessionMeta.estimated_tokens / 1000).toFixed(1)}k/12k
              {sessionMeta.has_compacted_memory ? " · Mem+" : ""}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!readOnlyNotice && (
          <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("chat")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                mode === "chat" ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <MessageSquare className="size-3" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMode("delegate")}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                mode === "delegate" ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ListTodo className="size-3" />
              Delegate Task
            </button>
          </div>
          )}
          {!full && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Restore size" : "Expand chat window"}
            className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground hover:text-foreground"
          >
            {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
          )}
        </div>
      </CardHeader>

      <CardContent className={`flex flex-col gap-3 ${expanded || full ? "flex-1 min-h-0" : ""}`}>
        <div
          ref={scrollRef}
          className={`flex flex-col gap-2.5 overflow-y-auto rounded-xl border border-border bg-background/60 p-3 ${
            expanded || full ? "flex-1 min-h-0" : "h-[420px]"
          }`}
        >
          {loading ? (
            <p className="m-auto text-xs text-muted-foreground">Loading conversation...</p>
          ) : messages.length === 0 ? (
            <p className="m-auto max-w-xs text-center text-xs text-muted-foreground">
              Chat directly with {agentName} or switch to <strong>Delegate Task</strong> to assign prioritized work.
            </p>
          ) : (
            messages.map((m) => {
              const isUser = m.role === "user";
              const prio = (m.priority as Priority | undefined) ?? undefined;
              return (
                <div
                  key={m.id}
                  className={`flex max-w-[88%] flex-col gap-1 rounded-xl px-3 py-2 ${full ? "text-sm" : "text-xs"} ${
                    isUser
                      ? "self-end bg-primary/15 text-foreground border border-primary/30"
                      : "self-start bg-card text-foreground border border-border"
                  }`}
                >
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="font-semibold">{isUser ? "You" : agentName}</span>
                    {prio && PRIORITY_STYLE[prio] && (
                      <Badge variant="outline" className={`px-1.5 py-0 text-[9px] uppercase ${PRIORITY_STYLE[prio]}`}>
                        {prio}
                      </Badge>
                    )}
                    {m.task_id && (
                      <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[9px]">
                        task:{m.task_id.slice(0, 6)}
                      </Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{isUser ? m.content : withLinks(m.content)}</p>
                </div>
              );
            })
          )}
          {waitingReply && (
            <div className="flex max-w-[88%] flex-col gap-1 self-start rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground">
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="font-semibold">{agentName}</span>
                <span className="text-primary">{streamingText ? "streaming..." : "thinking"}</span>
              </div>
              {streamingText ? (
                <p className="whitespace-pre-wrap leading-relaxed">
                  {streamingText}
                  <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-primary align-middle" />
                </p>
              ) : (
                <div className="flex items-center gap-1 py-1" aria-label="Agent is typing">
                  <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                </div>
              )}
            </div>
          )}
        </div>

        {readOnlyNotice ? (
          readOnlyNotice
        ) : (
          <>
        {mode === "delegate" && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/50 px-3 py-2">
            <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Flag className="size-3 text-primary" />
              Priority:
            </span>
            {(["critical", "high", "medium", "low"] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                  priority === p ? PRIORITY_STYLE[p] : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {p}
              </button>
            ))}

            {canDelegateToBots && botOptions.length > 0 && (
              <select
                value={targetBotId}
                onChange={(e) => setTargetBotId(e.target.value)}
                className="ml-auto rounded-md border border-border bg-card px-2 py-1 text-xs outline-none focus:border-primary"
              >
                <option value="">Auto-route within Marketing</option>
                {botOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    Assign → {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {attachedContext && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px]">
            <span className="truncate font-medium text-primary">
              Attached: {attachedContext.label}
            </span>
            <button
              type="button"
              onClick={() => setAttachedContext(null)}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              ×
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              mode === "delegate"
                ? `Delegate a ${priority} priority task to ${agentName}...`
                : `Message ${agentName}...`
            }
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <Button type="submit" size="sm" disabled={sending || !input.trim()} className="gap-1.5">
            <Send className="size-3.5" />
            {sending ? "Sending..." : mode === "delegate" ? "Delegate" : "Send"}
          </Button>
        </form>
          </>
        )}

        {warning && <p className="text-[11px] text-amber-400">{warning}</p>}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

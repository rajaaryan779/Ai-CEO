"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, ListTodo, Maximize2, MessageSquare, Minimize2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  task_id?: string | null;
  priority?: string | null;
  created_at: string;
};

type Priority = "critical" | "high" | "medium" | "low";

const PRIORITY_STYLE: Record<Priority, string> = {
  critical: "border-red-500/60 bg-red-500/15 text-red-400",
  high: "border-amber-500/60 bg-amber-500/15 text-amber-300",
  medium: "border-sky-500/50 bg-sky-500/10 text-sky-300",
  low: "border-zinc-700 bg-zinc-800/60 text-zinc-400",
};

export function AgentChatPanel({
  agentKey,
  agentName,
  canDelegateToBots = false,
  botOptions = [],
}: {
  agentKey: string;
  agentName: string;
  canDelegateToBots?: boolean;
  botOptions?: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"chat" | "delegate">("chat");
  const [priority, setPriority] = useState<Priority>("medium");
  const [targetBotId, setTargetBotId] = useState<string>("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/agents/${encodeURIComponent(agentKey)}/chat`)
      .then((r) => r.json())
      .then((json: { messages?: ChatMessage[]; warning?: string }) => {
        if (active && Array.isArray(json.messages)) {
          setMessages(json.messages);
        }
        if (active && json.warning) setWarning(json.warning);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agentKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setSending(true);
    setError(null);

    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode,
          priority,
          ...(canDelegateToBots && mode === "delegate" && targetBotId ? { target_bot_id: targetBotId } : {}),
          run_now: true,
        }),
      });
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
      setMessages((prev) => [
        ...prev,
        ...(json.userMessage ? [json.userMessage] : []),
        ...(json.assistantMessage ? [json.assistantMessage] : []),
      ]);
      setInput("");
      if (mode === "delegate") router.refresh();
    } catch {
      setError("Network error while contacting agent");
    } finally {
      setSending(false);
    }
  }

  return (
    <Card className={expanded ? "fixed inset-4 z-50 flex flex-col border-border bg-card shadow-2xl" : "border-border/80"}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-primary" />
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">
            Chat &amp; Delegate — {agentName}
          </CardTitle>
        </div>
        <div className="flex items-center gap-2">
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
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Restore size" : "Expand chat window"}
            className="rounded-lg border border-border bg-background p-1.5 text-muted-foreground hover:text-foreground"
          >
            {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </CardHeader>

      <CardContent className={`flex flex-col gap-3 ${expanded ? "flex-1 min-h-0" : ""}`}>
        <div
          ref={scrollRef}
          className={`flex flex-col gap-2.5 overflow-y-auto rounded-xl border border-border bg-background/60 p-3 ${
            expanded ? "flex-1 min-h-0" : "h-[420px]"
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
                  className={`flex max-w-[88%] flex-col gap-1 rounded-xl px-3 py-2 text-xs ${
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
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                </div>
              );
            })
          )}
        </div>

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

        {warning && <p className="text-[11px] text-amber-400">{warning}</p>}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

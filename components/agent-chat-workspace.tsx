"use client";

import { useCallback, useEffect, useState } from "react";
import { History, MessageSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AgentChatPanel } from "@/components/agent-chat-panel";

type ChatThread = {
  id: string;
  title: string;
  active: boolean;
  message_count: number;
  created_at: string;
  updated_at: string;
};

function groupLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  if (days < 30) return "Previous 30 days";
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function shortWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Full-page chat with an agent: a history sidebar of past conversations (like ChatGPT)
 * and the conversation itself. The open conversation takes new messages; older ones
 * open read-only with a button to continue them.
 */
export function AgentChatWorkspace({
  agentKey,
  agentName,
  canDelegateToBots = false,
  botOptions = [],
  heightClass = "h-[calc(100vh-11rem)]",
}: {
  agentKey: string;
  agentName: string;
  canDelegateToBots?: boolean;
  botOptions?: Array<{ id: string; name: string }>;
  heightClass?: string;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [panelKey, setPanelKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const refreshThreads = useCallback(async () => {
    const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/sessions`).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { threads?: ChatThread[]; warning?: string; error?: string } | null;
    if (json?.threads) setThreads(json.threads);
    setWarning(json?.warning ?? null);
    if (json?.error) setError(json.error);
    setLoaded(true);
    return json?.threads ?? [];
  }, [agentKey]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await refreshThreads();
      if (alive) setSelected((cur) => cur ?? list.find((t) => t.active)?.id ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [refreshThreads]);

  const activeThread = threads.find((t) => t.active) ?? null;
  const selectedThread = threads.find((t) => t.id === selected) ?? null;
  // The open conversation is shown through the live chat endpoint; anything else read-only from history.
  const viewingActive = !selectedThread || selectedThread.active;

  async function act(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not change chats");
        return;
      }
      const list = await refreshThreads();
      setSelected(list.find((t) => t.active)?.id ?? null);
      setPanelKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  const groups: Array<{ label: string; items: ChatThread[] }> = [];
  for (const t of threads) {
    const label = t.active ? "Current" : groupLabel(t.updated_at);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(t);
    else groups.push({ label, items: [t] });
  }

  return (
    <div className={`flex flex-col md:flex-row ${heightClass} min-h-[520px] overflow-hidden rounded-xl border border-border bg-card`}>
      <aside className="flex max-h-44 w-full shrink-0 flex-col border-b md:max-h-none md:w-64 md:border-r md:border-b-0 border-border bg-background/40">
        <div className="flex items-center justify-between gap-2 border-b border-border p-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <History className="size-3.5" />
            Chat history
          </span>
          <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={busy} onClick={() => act({ action: "new" })}>
            <Plus className="size-3.5" />
            New chat
          </Button>
        </div>
        <nav aria-label="Past conversations" className="flex-1 overflow-y-auto p-2">
          {!loaded ? (
            <p className="p-2 text-xs text-muted-foreground">Loading history...</p>
          ) : threads.length === 0 ? (
            <p className="p-2 text-xs text-muted-foreground">No conversations yet. Send a message to start one.</p>
          ) : (
            groups.map((g) => (
              <div key={g.label} className="mb-3">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</p>
                <ul className="flex flex-col gap-0.5">
                  {g.items.map((t) => {
                    const isSel = t.id === (selected ?? activeThread?.id);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(t.id);
                            setPanelKey((k) => k + 1);
                          }}
                          aria-current={isSel ? "true" : undefined}
                          className={`flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors ${
                            isSel ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-xs font-medium">
                            <MessageSquare className="size-3 shrink-0" />
                            <span className="truncate">{t.title}</span>
                          </span>
                          <span className="pl-[18px] text-[10px] text-muted-foreground tabular-nums">
                            {shortWhen(t.updated_at)} · {t.message_count} msg
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </nav>
        {(warning || error) && (
          <p className={`border-t border-border p-2 text-[11px] ${error ? "text-destructive" : "text-amber-400"}`}>{error ?? warning}</p>
        )}
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col p-3">
        <AgentChatPanel
          key={`${viewingActive ? "active" : selected}-${panelKey}`}
          variant="full"
          agentKey={agentKey}
          agentName={agentName}
          canDelegateToBots={canDelegateToBots}
          botOptions={botOptions}
          threadId={viewingActive ? activeThread?.id : (selected ?? undefined)}
          onTurnComplete={() => void refreshThreads()}
          readOnlyNotice={
            viewingActive ? undefined : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs text-muted-foreground">
                <span>
                  {selectedThread?.id === "legacy"
                    ? "Messages from before chat history was kept. Read-only."
                    : "An earlier conversation. Continue it to send new messages here."}
                </span>
                {selectedThread?.id !== "legacy" && (
                  <Button size="sm" className="h-7 text-xs" disabled={busy} onClick={() => act({ action: "resume", thread_id: selected! })}>
                    Continue this chat
                  </Button>
                )}
              </div>
            )
          }
        />
      </section>
    </div>
  );
}

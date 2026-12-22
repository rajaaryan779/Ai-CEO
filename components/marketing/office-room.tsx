"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PixelOffice } from "@/components/marketing/pixel-office/PixelOffice";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";

const STATUS_BADGE: Record<string, { label: string; dot: string; text: string }> = {
  working: { label: "Working", dot: "#22c55e", text: "text-success" },
  awaiting: { label: "Needs Approval", dot: "#f59e0b", text: "text-attention" },
  queued: { label: "Queued", dot: "#38bdf8", text: "text-sky-400" },
  paused: { label: "Paused", dot: "#ef4444", text: "text-destructive" },
  idle: { label: "Ready", dot: "#a1a1aa", text: "text-muted-foreground" },
};

function openAgentWindow(botId: string) {
  const target =
    botId === "__ceo"
      ? "/agents/ceo"
      : botId === "__marketing_head"
        ? "/agents/marketing"
        : `/departments/marketing/agents/${botId}`;
  window.open(target, "_blank", "noopener,noreferrer");
}

export function OfficeRoom({
  bots,
}: {
  bots: MergedMarketingBot[];
  onSelectBot?: (botId: string) => void;
}) {
  const workingCount = bots.filter((b) => b.status === "working").length;
  const awaitingCount = bots.filter((b) => b.status === "awaiting").length;

  return (
    <div className="flex flex-col gap-4">
      <Card className="overflow-hidden border-border/80">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Marketing Town Office (Live Workspace)</CardTitle>
            <p className="text-xs text-muted-foreground">
              Your specialized AI employees working at their desks. Click any employee to open their dedicated workspace in a new tab.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="gap-1.5 text-xs">
              <span className="size-2 rounded-full bg-success" />
              {workingCount} working
            </Badge>
            {awaitingCount > 0 && (
              <Badge variant="outline" className="gap-1.5 border-attention/50 text-xs text-attention">
                <span className="size-2 rounded-full bg-attention" />
                {awaitingCount} waiting approval
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-3 sm:p-5">
          <PixelOffice bots={bots} onOpenAgent={openAgentWindow} />
        </CardContent>
      </Card>

      {/* Live Desk Status Strip (Quick Click-to-Configure) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bots.map((bot) => {
          const st = STATUS_BADGE[bot.status] ?? STATUS_BADGE.idle;
          return (
            <button
              key={bot.id}
              type="button"
              onClick={() => openAgentWindow(bot.id)}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-primary/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: bot.color }} />
                  <span className="truncate text-sm font-semibold">{bot.display_name}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {bot.active_task ?? bot.role_summary}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className={`text-[11px] font-medium ${st.text}`}>{st.label}</span>
                <p className="text-[11px] tabular-nums text-muted-foreground">
                  {bot.credit_cap_usd !== null
                    ? `$${bot.credit_spent_usd.toFixed(2)} / $${bot.credit_cap_usd.toFixed(2)}`
                    : bot.effective_model}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

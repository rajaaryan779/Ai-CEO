"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Megaphone, Plus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import type { MarketingWorkspaceData } from "@/lib/marketing/workspace";

export function DepartmentHeader({ data }: { data: MarketingWorkspaceData }) {
  const router = useRouter();
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalText, setGoalText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const running = data.bots.filter((b) => b.status === "working").length;
  const awaiting = data.tasks.filter((t) => t.status === "needs_approval").length;
  const done = data.tasks.filter((t) => t.status === "done").length;

  async function dispatchGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalText.trim()) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/marketing/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: goalText.trim(), run_now: true }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg(json.error ?? "Failed to dispatch goal");
      return;
    }
    setGoalText("");
    setGoalOpen(false);
    router.refresh();
  }

  return (
    <header className="border-b border-border bg-card/60 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:flex-nowrap">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Ai-CEO Overview
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Megaphone className="size-4.5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-semibold leading-none">{data.business.name} · Marketing Department</h1>
                  <Badge variant={running > 0 ? "default" : "outline"} className="text-[11px]">
                    {running > 0 ? `${running} bot working` : "Standby"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Supervisor: {data.supervisor ?? "Unassigned (Team page)"} · Timezone: {data.settings.timezone}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setGoalOpen((v) => !v)} className="gap-1.5">
              <Plus className="size-3.5" />
              New Marketing Goal
            </Button>
            <ThemeToggle />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <StatPill label="Active Bots" value={`${data.bots.filter((b) => b.enabled).length} / ${data.bots.length}`} />
          <StatPill label="Tasks Done" value={`${data.taskTotals?.done ?? done} / ${data.taskTotals?.total ?? data.tasks.length}`} />
          <StatPill label="Needs Approval" value={String(awaiting)} highlight={awaiting > 0} />
          <StatPill label="Claims / Gaps" value={`${data.claims.length} / ${data.marketGaps.length}`} />
          <StatPill label="Spend Today" value={`$${data.spentToday.toFixed(2)} / $${data.settings.daily_spend_cap_usd}`} />
        </div>

        {goalOpen && (
          <form onSubmit={dispatchGoal} className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center">
            <Sparkles className="hidden size-4 shrink-0 text-primary sm:block" />
            <input
              value={goalText}
              onChange={(e) => setGoalText(e.target.value)}
              placeholder="e.g. Research Uber clone competitors, write 1 GEO article, and schedule 2 LinkedIn posts"
              className="flex-1 rounded-lg border border-border bg-card px-3 py-1.5 text-sm outline-none focus:border-primary"
            />
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? "Planning..." : "Dispatch & Run"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setGoalOpen(false)}>
                Cancel
              </Button>
            </div>
            {msg && <span className="text-xs text-destructive">{msg}</span>}
          </form>
        )}
      </div>
    </header>
  );
}

function StatPill({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${highlight ? "border-attention/50 bg-attention-soft" : "border-border bg-background/70"}`}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={`text-sm font-semibold tabular-nums ${highlight ? "text-attention" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

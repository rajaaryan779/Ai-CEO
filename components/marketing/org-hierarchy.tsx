"use client";

import Link from "next/link";
import { Bot, Megaphone, SlidersHorizontal, Target, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";

export function OrgHierarchy({
  supervisor,
  bots,
  totalTasks,
}: {
  supervisor: string | null;
  bots: MergedMarketingBot[];
  totalTasks: number;
  onSelectBot?: (botId: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Marketing Department Hierarchy</CardTitle>
        <p className="text-xs text-muted-foreground">
          Complete reporting chain from founder supervision and AI CEO down to every specialized Marketing employee bot. Click any bot to configure it.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-6 py-4">
        {/* Tier 1: Human Supervisor & AI CEO */}
        <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
          <Link
            href="/team"
            className="flex items-center gap-3 rounded-xl border border-border bg-background/70 p-3.5 hover:border-primary/50"
          >
            <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card">
              <UserRound className="size-4.5" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Human Supervisor</p>
              <p className="text-sm font-semibold">{supervisor ?? "Assign on Team page"}</p>
            </div>
          </Link>

          <Link
            href="/agents/ceo"
            className="flex items-center gap-3 rounded-xl border border-border bg-background/70 p-3.5 hover:border-primary/50"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Target className="size-4.5" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Orchestrator</p>
              <p className="text-sm font-semibold">AI CEO</p>
            </div>
          </Link>
        </div>

        <div className="h-6 w-px bg-border" aria-hidden />

        {/* Tier 2: Marketing Lead */}
        <div className="flex w-full max-w-md items-center justify-between rounded-xl border-2 border-primary/50 bg-primary/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary text-white">
              <Megaphone className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">Marketing Lead</p>
              <p className="text-xs text-muted-foreground">Routes goals, enforces strategy &amp; weekly reviews</p>
            </div>
          </div>
          <Badge variant="outline" className="tabular-nums">
            {totalTasks} tasks
          </Badge>
        </div>

        <div className="h-6 w-px bg-border" aria-hidden />

        {/* Tier 3: 6 Specialized Bots */}
        <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bots.map((bot) => (
            <div
              key={bot.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background/70 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-full text-white" style={{ background: bot.color }}>
                    <Bot className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{bot.display_name}</p>
                    <p className="text-[11px] text-muted-foreground">{bot.title}</p>
                  </div>
                </div>
                <Badge variant={bot.enabled ? "outline" : "destructive"} className="text-[10px]">
                  {bot.status}
                </Badge>
              </div>

              <p className="text-xs text-muted-foreground">{bot.role_summary}</p>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                <span>Model: {bot.effective_model}</span>
                <span>·</span>
                <span>Done: {bot.task_counts.done}</span>
                <span>·</span>
                <span>Queued: {bot.task_counts.queued}</span>
              </div>

              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={
                  <Link
                    href={`/departments/marketing/agents/${bot.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
                className="w-full gap-1.5"
              >
                <SlidersHorizontal className="size-3.5" />
                Configure Bot Settings
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

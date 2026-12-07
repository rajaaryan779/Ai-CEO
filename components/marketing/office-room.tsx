"use client";

import {
  BarChart3,
  CalendarClock,
  Compass,
  Megaphone,
  Monitor,
  Palette,
  Search,
  Send,
  ShieldCheck,
  Target,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";

const BOT_ICON: Record<string, LucideIcon> = {
  intel: Compass,
  seo: Search,
  creative: Palette,
  scheduler: CalendarClock,
  publisher: Send,
  analytics: BarChart3,
};

const STATUS_LABEL: Record<string, { text: string; pill: string }> = {
  working: { text: "Working at desk", pill: "border-primary/50 bg-primary/15 text-primary" },
  awaiting: { text: "Waiting approval", pill: "border-attention/50 bg-attention-soft text-attention" },
  queued: { text: "Task queued", pill: "border-border bg-muted text-foreground" },
  paused: { text: "Paused", pill: "border-destructive/40 bg-destructive/10 text-destructive" },
  idle: { text: "Online · Ready", pill: "border-success/40 bg-success/10 text-success" },
};

export function OfficeRoom({
  bots,
  onSelectBot,
}: {
  bots: MergedMarketingBot[];
  onSelectBot: (botId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {/* Virtual Office Floorplan */}
      <Card className="overflow-hidden border-border/80">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Marketing Employee Room (Live Workstations)</CardTitle>
            <p className="text-xs text-muted-foreground">
              Each specialized bot sits at its own workstation. Click any employee desk to open and configure that bot&apos;s settings, model, credit cap, and tools.
            </p>
          </div>
          <Badge variant="outline" className="text-xs">
            Click any desk to configure bot
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="relative rounded-2xl border border-border bg-background/80 p-5">
            {/* Subtle floor grid */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-2xl opacity-20"
              style={{
                backgroundImage:
                  "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
            />

            {/* Top Command Bridge: CEO -> Marketing Lead -> Policy Gate */}
            <div className="relative z-10 mb-6 grid gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-3 rounded-xl border border-border bg-card/90 px-3.5 py-2.5">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Target className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold">CEO Goal Bridge</p>
                  <p className="text-[11px] text-muted-foreground">Dispatches objectives automatically</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2.5">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary text-white">
                  <Megaphone className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold">Marketing Lead Desk</p>
                  <p className="text-[11px] text-muted-foreground">Routes tasks &amp; coordinates bots</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-attention/40 bg-attention-soft px-3.5 py-2.5">
                <span className="flex size-9 items-center justify-center rounded-full bg-attention/20 text-attention">
                  <ShieldCheck className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold">Policy &amp; Claims Gate</p>
                  <p className="text-[11px] text-muted-foreground">Checks every public post &amp; spend</p>
                </div>
              </div>
            </div>

            {/* 6 Employee Workstations */}
            <div className="relative z-10 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {bots.map((bot) => {
                const Icon = BOT_ICON[bot.id] ?? Monitor;
                const badge = STATUS_LABEL[bot.status] ?? STATUS_LABEL.idle;
                const isWorking = bot.status === "working";
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => onSelectBot(bot.id)}
                    className="group flex flex-col gap-3 rounded-2xl border border-border bg-card/95 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-lg focus:outline-none"
                  >
                    {/* Desk Header + Heartbeat */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        {bot.deskZone}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.pill}`}>
                        <span className={`size-1.5 rounded-full bg-current ${isWorking ? "animate-ping" : ""}`} />
                        {badge.text}
                      </span>
                    </div>

                    {/* Visual Bot-at-Desk Illustration */}
                    <div className="relative flex items-center gap-4 rounded-xl border border-border/70 bg-background/80 p-3">
                      {/* Bot Avatar */}
                      <div className="relative flex flex-col items-center">
                        <span
                          className={
                            "flex size-12 items-center justify-center rounded-full text-white shadow-md transition-transform group-hover:scale-105 " +
                            (isWorking ? "agent-ring" : "")
                          }
                          style={{ background: bot.color }}
                        >
                          <Icon className="size-5" />
                        </span>
                        <span className="mt-1 h-1.5 w-8 rounded-full bg-border" />
                      </div>

                      {/* Desk + Monitor Screen */}
                      <div className="flex flex-1 flex-col gap-1.5 rounded-lg border border-border bg-card px-3 py-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-muted-foreground">{bot.model_tier}</span>
                          <span className={`h-1.5 w-1.5 rounded-full ${bot.enabled ? "bg-success" : "bg-destructive"}`} />
                        </div>
                        <div className={`space-y-1 ${isWorking ? "bot-screen-active" : "opacity-65"}`}>
                          <div className="h-1.5 w-4/5 rounded bg-primary/50" />
                          <div className="h-1.5 w-3/5 rounded bg-muted-foreground/40" />
                          <div className="h-1.5 w-2/3 rounded bg-muted-foreground/30" />
                        </div>
                      </div>
                    </div>

                    {/* Bot Identity & Credit */}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold group-hover:text-primary">{bot.display_name}</h3>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          {bot.credit_cap_usd !== null
                            ? `$${bot.credit_spent_usd.toFixed(2)} / $${bot.credit_cap_usd.toFixed(2)}`
                            : `$${bot.daily_budget_usd.toFixed(2)}/d`}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {bot.active_task ?? bot.role_summary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Bot,
  CalendarClock,
  CheckCircle2,
  Compass,
  Globe,
  Megaphone,
  Palette,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type BotNode = {
  id: string;
  name: string;
  role: string;
  icon: LucideIcon;
  color: string;
  x: number;
  y: number;
  status: "active" | "ready" | "awaiting";
  tools: string[];
  inputs: string;
  outputs: string;
  collaboratesWith: string[];
};

const BOTS: BotNode[] = [
  {
    id: "intel",
    name: "Intelligence Bot",
    role: "Product surface, competitor diffs, ODI market gaps & Claims Library",
    icon: Compass,
    color: "#e11d48",
    x: 165,
    y: 155,
    status: "active",
    tools: MARKETING_BOTS.find((b) => b.id === "intel")?.defaultTools ?? [],
    inputs: "Company profile, competitor URLs, review signals",
    outputs: "ODI-ranked market gaps, Messaging House, Claims Library",
    collaboratesWith: ["SEO / GEO / AEO Bot", "Content & Creative Bot", "Ads & Analytics Bot"],
  },
  {
    id: "seo",
    name: "SEO / GEO / AEO Bot",
    role: "Buying-intent keywords, answer capsules, Schema.org JSON-LD & /llms.txt",
    icon: Search,
    color: "#f97316",
    x: 835,
    y: 155,
    status: "ready",
    tools: ["draft_seo_article", "plan_seo_refresh", "cluster_keywords", "audit_technical_seo"],
    inputs: "ODI market gaps, GSC decay alerts, AI citation probes",
    outputs: "GEO/AEO-scored article drafts, JSON-LD, refresh briefs",
    collaboratesWith: ["Intelligence Bot", "Content & Creative Bot", "Social & CMS Publisher"],
  },
  {
    id: "creative",
    name: "Content & Creative Bot",
    role: "Blogs, newsletters, PDF carousels, quote/stat cards & OG visuals",
    icon: Palette,
    color: "#ec4899",
    x: 130,
    y: 350,
    status: "ready",
    tools: ["draft_social_post", "draft_newsletter", "draft_press_release", "generate_visual_asset", "render_carousel_pdf"],
    inputs: "Messaging House, Claims Library, SEO briefs",
    outputs: "Grounded copy + Satori/PDF-lib/AI visuals with C2PA tags",
    collaboratesWith: ["SEO / GEO / AEO Bot", "Planner & Scheduler Bot", "Policy & Claims Gate"],
  },
  {
    id: "scheduler",
    name: "Planner & Scheduler Bot",
    role: "Tier 1-3 calendars, channel frequency caps & timezone publish queue",
    icon: CalendarClock,
    color: "#8b5cf6",
    x: 870,
    y: 350,
    status: "ready",
    tools: ["campaign_calendar", "next_available_slot", "publish_scheduled_workflow"],
    inputs: "Approved drafts, parent published URLs, channel caps (2/day)",
    outputs: "Sequenced calendar slots + GA4-aligned UTM links",
    collaboratesWith: ["Content & Creative Bot", "Social & CMS Publisher", "Ads & Analytics Bot"],
  },
  {
    id: "publisher",
    name: "Social & CMS Publisher",
    role: "WordPress REST/MCP, Blogspot, Custom Webhook, LinkedIn, X, IG & Email",
    icon: Send,
    color: "#14b8a6",
    x: 310,
    y: 485,
    status: "awaiting",
    tools: ["publish_article", "publish_social_post", "send_newsletter", "reply_in_community"],
    inputs: "Founder-approved content_items + Policy Gate pass",
    outputs: "Live posts, IndexNow pings, PDF / Word (.docx) exports",
    collaboratesWith: ["Planner & Scheduler Bot", "Ads & Analytics Bot"],
  },
  {
    id: "analytics",
    name: "Meta Ads & Analytics Bot",
    role: "Meta Ads Manager + CAPI, GA4 attribution & closed-loop feedback",
    icon: BarChart3,
    color: "#f59e0b",
    x: 690,
    y: 485,
    status: "ready",
    tools: ["draft_meta_ad_creative", "launch_meta_campaign", "sync_ga4_metrics", "sync_meta_insights"],
    inputs: "GA4 Data API, GSC/CrUX, Meta Insights, Sales CAPI stages",
    outputs: "Real KPI snapshots, fatigue pauses, lessons -> CEO & Intel Bot",
    collaboratesWith: ["Intelligence Bot", "SEO / GEO / AEO Bot", "Marketing Lead"],
  },
];

const HUB = { x: 500, y: 265 };
const CEO_NODE = { x: 500, y: 62 };
const GATE_NODE = { x: 500, y: 400 };

const COLLAB_LINKS: Array<{ from: [number, number]; to: [number, number]; kind: "route" | "collab" | "feedback" }> = [
  { from: [CEO_NODE.x, CEO_NODE.y], to: [HUB.x, HUB.y], kind: "route" },
  { from: [HUB.x, HUB.y], to: [GATE_NODE.x, GATE_NODE.y], kind: "collab" },
  { from: [165, 155], to: [835, 155], kind: "collab" },
  { from: [835, 155], to: [130, 350], kind: "collab" },
  { from: [130, 350], to: [870, 350], kind: "collab" },
  { from: [870, 350], to: [310, 485], kind: "collab" },
  { from: [310, 485], to: [690, 485], kind: "collab" },
  { from: [690, 485], to: [165, 155], kind: "feedback" },
];

function curvedPath(x1: number, y1: number, x2: number, y2: number, bend = 0.08) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = x1 + dx / 2 - dy * bend;
  const cy = y1 + dy / 2 + dx * bend;
  return `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
}

export type MarketingContentPreview = {
  id: string;
  title: string;
  kind: string;
  channel: string;
  status: string;
  created_at: string;
};

export function MarketingOffice({
  isWorking,
  pendingApprovals,
  queuedTasks,
  claimsCount,
  gapsCount,
  contentItems,
  mcpNames,
}: {
  isWorking: boolean;
  pendingApprovals: number;
  queuedTasks: number;
  claimsCount: number;
  gapsCount: number;
  contentItems: MarketingContentPreview[];
  mcpNames: string[];
}) {
  const [selectedId, setSelectedId] = useState<string>("intel");
  const selected = BOTS.find((b) => b.id === selectedId) ?? BOTS[0];

  const channels = [
    { name: "Blog / CMS (WordPress, Blogspot, Webhook)", kind: "article", cap: "3 / week", mode: "Draft + Export (.docx/.pdf)" },
    { name: "LinkedIn", kind: "social", cap: "2 / day · 4h gap", mode: "Dry-run until OAuth" },
    { name: "X (Twitter)", kind: "social", cap: "2 / day · 4h gap", mode: "Planned (Phase 4)" },
    { name: "Instagram & Threads", kind: "social", cap: "2 / day · 4h gap", mode: "Meta Graph (Phase 4-5)" },
    { name: "Newsletter (Resend)", kind: "newsletter", cap: "1 / week + 10% holdout", mode: "Dry-run until key" },
    { name: "Meta Ads Manager + CAPI", kind: "ad", cap: "Separate Ad Spend Cap", mode: "Sandbox / Phase 5" },
  ];

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Marketing Department Architecture</h2>
          <p className="text-sm text-muted-foreground">
            Interactive multi-bot office: CEO assigns goals → Marketing Lead routes → specialized bots collaborate through the Policy & Claims Gate → real analytics loop back.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5">
            <Bot className="size-3.5 text-primary" />6 specialized bots
          </Badge>
          <Badge variant="outline" className="gap-1.5">
            <ShieldCheck className="size-3.5 text-success" />
            {claimsCount} claims · {gapsCount} ODI gaps
          </Badge>
        </div>
      </div>

      <Tabs defaultValue="office" className="w-full">
        <TabsList className="grid w-full grid-cols-3 sm:w-fit">
          <TabsTrigger value="office">Office &amp; Live Flow</TabsTrigger>
          <TabsTrigger value="scheduler">Planner &amp; Scheduler</TabsTrigger>
          <TabsTrigger value="settings">Settings &amp; Channels</TabsTrigger>
        </TabsList>

        <TabsContent value="office" className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="size-4 text-primary" />
                    Live Bot Collaboration Map
                  </CardTitle>
                  <span className="text-xs text-muted-foreground">Click any bot node to inspect its pipeline</span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="relative w-full rounded-xl border border-border/70 bg-background/70" style={{ aspectRatio: "1000 / 560" }}>
                  <svg viewBox="0 0 1000 560" className="absolute inset-0 size-full" aria-hidden>
                    {/* Hub-to-bot routing edges */}
                    {BOTS.map((b) => {
                      const d = curvedPath(HUB.x, HUB.y, b.x, b.y, 0.08);
                      return (
                        <g key={`hub-${b.id}`}>
                          <path d={d} className="org-edge" data-state={isWorking ? "running" : "queued"} pathLength={1} />
                          {isWorking && <path d={d} className="org-flow" data-state="running" data-dir="out" />}
                        </g>
                      );
                    })}

                    {/* Inter-bot collaboration & feedback loop lines */}
                    {COLLAB_LINKS.map((l, idx) => {
                      const d = curvedPath(l.from[0], l.from[1], l.to[0], l.to[1], l.kind === "feedback" ? -0.14 : 0.06);
                      const state = l.kind === "feedback" ? "awaiting" : l.kind === "route" ? "running" : "idle";
                      return (
                        <g key={`link-${idx}`}>
                          <path
                            d={d}
                            className="org-edge"
                            data-state={state}
                            strokeDasharray={l.kind === "collab" ? "4 5" : undefined}
                            pathLength={1}
                          />
                          {l.kind !== "collab" && <path d={d} className="org-flow" data-state={state} data-dir="out" />}
                        </g>
                      );
                    })}
                  </svg>

                  {/* CEO Input Node */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                    style={{ left: "50%", top: "11%" }}
                  >
                    <div className="flex size-11 items-center justify-center rounded-full border border-primary/50 bg-primary/15 text-primary shadow-sm">
                      <Target className="size-5" />
                    </div>
                    <span className="rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-medium">CEO Objective</span>
                  </div>

                  {/* Marketing Lead Center Hub */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                    style={{ left: "50%", top: "47.3%" }}
                  >
                    <div
                      className={
                        "flex size-16 items-center justify-center rounded-full border-2 border-primary bg-primary/20 text-primary shadow-md " +
                        (isWorking ? "agent-ring" : "")
                      }
                    >
                      <Megaphone className="size-7" />
                    </div>
                    <span className="rounded bg-background/90 px-2 py-0.5 text-xs font-semibold">Marketing Lead</span>
                    <span className="text-[10px] text-muted-foreground">
                      {isWorking ? "routing tasks" : queuedTasks ? `${queuedTasks} queued` : "orchestrating"}
                    </span>
                  </div>

                  {/* Policy & Claims Gate Node */}
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                    style={{ left: "50%", top: "71.4%" }}
                  >
                    <div className="flex size-11 items-center justify-center rounded-full border border-amber-500/60 bg-amber-500/15 text-amber-400">
                      <ShieldCheck className="size-5" />
                    </div>
                    <span className="rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-medium">
                      Policy &amp; Claims Gate {pendingApprovals ? `(${pendingApprovals})` : ""}
                    </span>
                  </div>

                  {/* 6 Specialized Round Bots */}
                  {BOTS.map((b) => {
                    const Icon = b.icon;
                    const active = selectedId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedId(b.id)}
                        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 rounded-xl p-1 focus:outline-none"
                        style={{ left: `${(b.x / 1000) * 100}%`, top: `${(b.y / 560) * 100}%` }}
                      >
                        <span
                          className={
                            "flex size-12 items-center justify-center rounded-full text-white transition-transform duration-200 group-hover:scale-110 " +
                            (active ? "ring-2 ring-white ring-offset-2 ring-offset-background scale-110 " : "") +
                            (b.status === "active" && isWorking ? "agent-ring" : "")
                          }
                          style={{ background: b.color }}
                        >
                          <Icon className="size-5" />
                        </span>
                        <span className="rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap">
                          {b.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 bg-primary" /> CEO / Lead routing
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 border-t border-dashed border-muted-foreground" /> Inter-bot handoff
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 bg-amber-500" /> Analytics → Intelligence feedback loop
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Bot Inspector Panel */}
            <Card className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span
                    className="flex size-10 items-center justify-center rounded-full text-white"
                    style={{ background: selected.color }}
                  >
                    <selected.icon className="size-5" />
                  </span>
                  <div>
                    <CardTitle className="text-base">{selected.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">Specialized Marketing Sub-Agent</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4 text-sm">
                <p className="text-muted-foreground">{selected.role}</p>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Inputs</p>
                  <p className="mt-1">{selected.inputs}</p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Outputs</p>
                  <p className="mt-1">{selected.outputs}</p>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Collaborates With</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.collaboratesWith.map((c) => (
                      <Badge key={c} variant="secondary" className="text-xs">
                        {c}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Tools</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.tools.map((t) => (
                      <code key={t} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                        {t}
                      </code>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Automatic Collaboration & Feedback Loop */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <RefreshCw className="size-4 text-amber-400" />
                Automated Task Routing &amp; Feedback Loop
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-4">
              {[
                { step: "1. Trigger", title: "CEO or Direct Goal", desc: "New objective enters Marketing Lead with Messaging House + ODI gaps." },
                { step: "2. Collaborate", title: "Multi-Bot Chain", desc: "Intel Bot -> SEO/GEO Bot -> Content & Creative Bot -> Scheduler Bot." },
                { step: "3. Gate", title: "Claims & Policy Check", desc: "Validates Claims Library, banned phrases, and queues founder approval." },
                { step: "4. Feedback", title: "Measure & Re-route", desc: "GA4, GSC & Meta CAPI results feed back into Intel Bot & next CEO plan." },
              ].map((item) => (
                <div key={item.step} className="rounded-lg border border-border bg-background/60 p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">{item.step}</span>
                  <p className="mt-1 text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="scheduler" className="mt-4 flex flex-col gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Channel Planner &amp; Publishing Queue</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Channel lanes, cadence limits, and upcoming drafts (`ilamy-calendar` drag-and-drop `/calendar` arrives in Phase 4).
                </p>
              </div>
              <Link href="/campaigns" className="text-xs font-medium text-primary hover:underline">
                Open Campaigns →
              </Link>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {channels.map((ch) => (
                  <div key={ch.name} className="flex flex-col gap-1.5 rounded-lg border border-border bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{ch.name}</span>
                      <Badge variant="outline" className="text-[11px]">{ch.cap}</Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">{ch.mode}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Recent Content Queue ({contentItems.length})
                </p>
                {contentItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No content drafts queued yet. Assign a marketing goal on Overview to populate the planner.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {contentItems.map((c) => (
                      <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant="secondary" className="text-[11px]">{c.kind}</Badge>
                          <span className="truncate font-medium">{c.title}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{c.channel}</span>
                          <Badge variant="outline">{c.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-4 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings2 className="size-4 text-primary" />
                Department Governance &amp; Guardrails
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Publish Gate &amp; Claims Substantiation</span>
                <Badge variant="outline" className="gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Enforced in code
                </Badge>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Social Frequency Cap</span>
                <span className="text-muted-foreground">2 posts / channel / day (4h gap)</span>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Registered Claims Library</span>
                <span className="tabular-nums text-muted-foreground">{claimsCount} claims</span>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span>ODI Market Gaps Tracked</span>
                <span className="tabular-nums text-muted-foreground">{gapsCount} open</span>
              </div>
              <div className="flex gap-3 pt-2 text-xs">
                <Link href="/rules" className="text-primary hover:underline">Manage Rules &amp; Spend Caps →</Link>
                <Link href="/knowledge" className="text-primary hover:underline">Messaging House &amp; Docs →</Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe className="size-4 text-primary" />
                Connected Platforms &amp; MCP Servers
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Blog / CMS (WordPress, Blogspot, Webhook)</span>
                <Badge variant="outline">Dry-run / Configurable</Badge>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Meta Business (Ads, CAPI, Pages, IG, Threads)</span>
                <Badge variant="outline">Phase 5 (Free Direct API)</Badge>
              </div>
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span>Google Analytics (GA4) &amp; Search Console</span>
                <Badge variant="outline">Phase 2 / Phase 4</Badge>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span>Connected MCP Servers</span>
                <span className="text-muted-foreground">
                  {mcpNames.length ? mcpNames.join(", ") : "None connected yet"}
                </span>
              </div>
              <div className="flex gap-3 pt-2 text-xs">
                <Link href="/connections" className="text-primary hover:underline">Configure Connections &amp; MCP →</Link>
                <Link href="/data" className="text-primary hover:underline">KPI Data Intake →</Link>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  );
}

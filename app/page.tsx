import {
  TrendingUp,
  TrendingDown,
  Target,
  ListChecks,
  Activity,
  Lightbulb,
  ClipboardList,
  Wrench,
  ShieldCheck,
  CheckCircle2,
  LineChart,
  Gauge,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  Building2,
  Circle,
  RefreshCw,
  Database,
  NotebookPen,
  Inbox,
  Scale,
  BookOpen,
  Megaphone,
  Flag,
  ShieldX,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase/server";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NewObjectiveForm } from "@/components/new-objective-form";
import { RunTaskButton } from "@/components/run-task-button";
import { ApprovalButtons } from "@/components/approval-buttons";
import { CompleteTaskButtons } from "@/components/team-forms";
import { supervisorOf, teamFor } from "@/lib/team";
import { PUBLIC_TOOLS } from "@/lib/policy/scopes";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { SiteHeader } from "@/components/site-header";
import { KPIS } from "@/lib/kpis/metrics";
import { destinationLine } from "@/lib/connectors/article-site";
import { htmlToText } from "@/lib/marketing/seo";
import { parseProfile, runwayMonths } from "@/lib/company/profile";
import { Sparkline } from "@/components/sparkline";
import { AnimatePresence } from "@/components/motion";
import { MotionCard, cardHover } from "@/components/motion-card";
import { MotionRow, rowMotion } from "@/components/motion-row";
import { MotionPanel } from "@/components/motion-panel";
import { PulseDot } from "@/components/pulse-dot";
import { KpiValue } from "@/components/kpi-value";
import { AgentChip, Spectrum } from "@/components/agent-chip";
import { TeamStrip } from "@/components/team-strip";
import { OrgMap } from "@/components/org-map";
import { AgentAssetsPanel } from "@/components/agent-assets-panel";
import { KnowledgeBase } from "@/components/knowledge/knowledge-base";
import { eventSummary } from "@/lib/event-summary";
import { requirePageSession } from "@/lib/auth/page";

// For these, a rise is bad news.
const LOWER_IS_BETTER = new Set<string>([]);
// Each KPI keeps its own Prism colour; good or bad is carried by the delta line below it.
const KPI_COLOR = ["#ef4444", "#f97316", "#fb7185", "#a1a1aa", "#f59e0b"];

const EXEC_LABEL: Record<string, string> = { cfo: "CFO", coo: "COO", chief_of_staff: "Chief of Staff" };

type Decision = {
  id: string;
  when: string;
  who: string;
  what: string;
  why: string | null;
  alternatives: { option: string; why_not: string }[];
  reviewAt: string | null;
};

const TASK_BADGE: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; className?: string }> = {
  queued: { variant: "secondary" },
  running: { variant: "outline", className: "border-primary text-primary" },
  needs_approval: { variant: "outline", className: "border-attention/40 bg-attention-soft text-attention" },
  done: { variant: "outline", className: "border-transparent bg-success/10 text-success" },
  failed: { variant: "destructive" },
};

const EVENT_ICON: Record<string, { icon: LucideIcon; className: string }> = {
  plan_created: { icon: ClipboardList, className: "text-primary" },
  tool_chosen: { icon: Wrench, className: "text-primary" },
  policy_decision: { icon: ShieldCheck, className: "text-attention" },
  tool_result: { icon: CheckCircle2, className: "text-success" },
  kpi_simulated: { icon: LineChart, className: "text-teal-600 dark:text-teal-400" },
  outcome_evaluated: { icon: Gauge, className: "text-indigo-600 dark:text-indigo-400" },
  lesson_learned: { icon: Lightbulb, className: "text-warning" },
  agent_error: { icon: AlertTriangle, className: "text-destructive" },
  approval_approved: { icon: ThumbsUp, className: "text-success" },
  approval_rejected: { icon: ThumbsDown, className: "text-destructive" },
  business_seeded: { icon: Building2, className: "text-muted-foreground" },
  ceo_review: { icon: Scale, className: "text-primary" },
  ceo_review_failed: { icon: AlertTriangle, className: "text-destructive" },
  department_report_to_ceo: { icon: NotebookPen, className: "text-primary" },
  replan_triggered: { icon: RefreshCw, className: "text-warning" },
  kpi_ingested: { icon: Database, className: "text-teal-600 dark:text-teal-400" },
  company_profile_updated: { icon: Building2, className: "text-primary" },
  report_created: { icon: NotebookPen, className: "text-indigo-600 dark:text-indigo-400" },
  recommendation_accepted: { icon: ListChecks, className: "text-primary" },
  rule_changed: { icon: ShieldCheck, className: "text-attention" },
  governance_updated: { icon: ShieldCheck, className: "text-attention" },
  budget_blocked: { icon: AlertTriangle, className: "text-warning" },
  approval_expired: { icon: AlertTriangle, className: "text-muted-foreground" },
  knowledge_used: { icon: BookOpen, className: "text-teal-600 dark:text-teal-400" },
  document_added: { icon: BookOpen, className: "text-primary" },
  document_updated: { icon: BookOpen, className: "text-primary" },
  document_removed: { icon: BookOpen, className: "text-muted-foreground" },
  lessons_distilled: { icon: Lightbulb, className: "text-warning" },
  task_assigned: { icon: ClipboardList, className: "text-primary" },
  human_task_done: { icon: CheckCircle2, className: "text-success" },
  human_task_blocked: { icon: AlertTriangle, className: "text-destructive" },
  team_member_added: { icon: Building2, className: "text-muted-foreground" },
  team_member_removed: { icon: Building2, className: "text-muted-foreground" },
  campaign_drafted: { icon: Megaphone, className: "text-primary" },
  campaign_approved: { icon: Megaphone, className: "text-success" },
  campaign_midpoint: { icon: Gauge, className: "text-indigo-600 dark:text-indigo-400" },
  campaign_off_track: { icon: AlertTriangle, className: "text-warning" },
  campaign_completed: { icon: Flag, className: "text-success" },
  campaign_cancelled: { icon: Megaphone, className: "text-muted-foreground" },
  publish_gate: { icon: ShieldCheck, className: "text-success" },
  // a publish_gate event whose payload says passed: false
  publish_gate_failed: { icon: ShieldX, className: "text-destructive" },
};
const DEFAULT_EVENT_ICON = { icon: Circle, className: "text-muted-foreground" };

export const dynamic = "force-dynamic";


type Task = {
  id: string;
  agent: string;
  description: string;
  status: string;
  created_at: string;
  team_members: { name: string } | null;
};

type Event = {
  id: string;
  agent: string | null;
  type: string;
  payload: Record<string, unknown>;
  created_at: string;
};

export default async function Home() {
  await requirePageSession();
  const supabase = getSupabase();

  const { data: business } = await supabase
    .from("businesses")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!business) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-center text-muted-foreground">
        No business seeded yet. Run{" "}
        <code className="mx-1 rounded bg-muted px-1.5 py-0.5">supabase db reset</code> to load the
        seed data.
      </div>
    );
  }

  const [
    { data: snapshots },
    { data: objectives },
    { data: tasks },
    { data: events },
    { data: lessons },
    { data: brief },
    { data: pending },
    { data: decisions },
    { data: founderEvents },
  ] = await Promise.all([
      supabase
        .from("kpi_snapshots")
        .select("metric, value, ts")
        .eq("business_id", business.id)
        .order("ts", { ascending: true }),
      supabase.from("objectives").select("*").eq("business_id", business.id).eq("kind", "goal"),
      supabase
        .from("tasks")
        .select("id, agent, description, status, created_at, team_members(name), objectives!inner(business_id)")
        .eq("objectives.business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("events")
        .select("id, agent, type, payload, created_at")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("lessons")
        .select("id, agent, text, confidence, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("reports")
        .select("headline, summary, body, created_at")
        .eq("business_id", business.id)
        .eq("agent", "chief_of_staff")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("tasks")
        .select("id, agent, description, created_at, objectives!inner(business_id)")
        .eq("objectives.business_id", business.id)
        .eq("status", "needs_approval")
        .order("created_at", { ascending: true }),
      supabase
        .from("decisions")
        .select("id, agent, decision, rationale, alternatives, review_at, created_at")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("events")
        .select("id, agent, type, payload, created_at, tasks(description)")
        .eq("business_id", business.id)
        .in("type", ["approval_approved", "approval_rejected", "recommendation_accepted"])
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  // What each waiting task wants to do and which rule held it, from its own events.
  const pendingIds = (pending ?? []).map((t) => t.id);
  const { data: pendingEvents } = pendingIds.length
    ? await supabase
        .from("events")
        .select("task_id, type, payload, created_at")
        .in("task_id", pendingIds)
        .in("type", ["tool_chosen", "policy_decision"])
        .order("created_at", { ascending: false })
    : { data: [] };
  // Held drafts: the founder reads the full text, not just the tool params.
  const contentIds = (pendingEvents ?? []).flatMap((e) => {
    const id = e.type === "tool_chosen" && (e.payload as { params?: { content_id?: unknown } }).params?.content_id;
    return typeof id === "string" ? [id] : [];
  });
  const { data: drafts } = contentIds.length
    ? await supabase.from("content_items").select("id, kind, title, body, channel, seo").in("id", contentIds)
    : { data: [] };
  const team = await teamFor(business.id);
  // Regulated businesses: a public draft needs an expert reviewer to sign off.
  const regulated = (business.profile as { regulated?: unknown } | null)?.regulated === true;
  const experts = team.filter((m) => m.expert_reviewer).map((m) => ({ id: m.id, name: m.name }));
  const approvals = (pending ?? []).map((t) => {
    const own = (pendingEvents ?? []).filter((e) => e.task_id === t.id);
    const chosen = own.find((e) => e.type === "tool_chosen")?.payload as
      | { tool?: string; params?: Record<string, unknown>; reasoning?: string }
      | undefined;
    const policy = own.find((e) => e.type === "policy_decision")?.payload as { reason?: string } | undefined;
    return {
      ...t,
      tool: chosen?.tool,
      params: chosen?.params ?? {},
      reasoning: chosen?.reasoning,
      draft: (drafts ?? []).find((d) => d.id === chosen?.params?.content_id),
      rule: policy?.reason,
      supervisor: supervisorOf(team, t.agent)?.name ?? null,
      reviewers: regulated && chosen?.tool && PUBLIC_TOOLS.has(chosen.tool) ? experts : undefined,
    };
  });

  const decisionLog: Decision[] = [
    ...(decisions ?? []).map((d) => ({
      id: d.id,
      when: d.created_at,
      who: d.agent === "ceo" ? "CEO" : d.agent,
      what: d.decision,
      why: d.rationale,
      alternatives: (d.alternatives ?? []) as { option: string; why_not: string }[],
      reviewAt: d.review_at,
    })),
    ...(founderEvents ?? []).map((e) => {
      const p = e.payload as { action?: string; assigned_to?: string; reason?: string };
      const task = (e.tasks as unknown as { description?: string } | null)?.description ?? "a task";
      const what =
        e.type === "approval_approved"
          ? `Approved: ${task}`
          : e.type === "approval_rejected"
            ? `Rejected: ${task}`
            : `Gave ${p.assigned_to} a task from the ${EXEC_LABEL[e.agent ?? ""] ?? e.agent}'s advice: ${p.action}`;
      return { id: e.id, when: e.created_at, who: "You", what, why: null, alternatives: [], reviewAt: null };
    }),
  ]
    .sort((a, b) => Date.parse(b.when) - Date.parse(a.when))
    .slice(0, 20);

  const needsYou = ((brief?.body as { recommendations?: { action: string; owner: string }[] } | undefined)
    ?.recommendations ?? []).filter((r) => /founder/i.test(r.owner));

  const parsedProfile = parseProfile(business.profile);
  const runway = parsedProfile.ok ? runwayMonths(parsedProfile.profile) : null;

  const byMetric = new Map<string, { value: number; ts: string }[]>();
  for (const row of snapshots ?? []) {
    const list = byMetric.get(row.metric) ?? [];
    list.push({ value: Number(row.value), ts: row.ts });
    byMetric.set(row.metric, list);
  }

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        <OrgMap business={business} runway={runway} />

        <div className="md:hidden">
          <TeamStrip businessId={business.id} />
        </div>

        <MotionCard initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <NotebookPen className="size-4 text-primary" aria-hidden />
              Today&apos;s brief
            </CardTitle>
            <Link href="/agents" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Executive team
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {brief ? (
              <>
                <div className="flex flex-col gap-1">
                  <p className="font-heading text-lg font-semibold">{brief.headline}</p>
                  <p className="text-sm text-muted-foreground">{brief.summary}</p>
                </div>
                {needsYou.length > 0 && (
                  <div className="flex flex-col gap-1.5 rounded-lg bg-attention-soft px-3 py-2.5">
                    <p className="text-sm font-semibold text-attention">Needs you</p>
                    <ul className="list-disc pl-5 text-sm marker:text-attention">
                      {needsYou.map((r, i) => (
                        <li key={i}>{r.action}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Written by the Chief of Staff, {new Date(brief.created_at).toLocaleString()}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No brief yet. Run the executive review on the Agents page.
              </p>
            )}
          </CardContent>
        </MotionCard>

        {approvals.length > 0 && (
          <MotionCard initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glow-ring outline-2 outline-attention/40">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Inbox className="size-4 text-attention" aria-hidden />
                Needs your approval
              </CardTitle>
              <Badge variant="outline" className="border-transparent bg-attention text-white dark:text-black">
                {approvals.length} waiting
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-col divide-y">
              {approvals.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex flex-col gap-1 text-sm">
                    <p>
                      <AgentChip agent={a.agent} /> wants to{" "}
                      <code className="rounded bg-muted px-1 font-mono text-xs">{a.tool ?? "act"}</code>
                      {Object.keys(a.params).length > 0 && (
                        <span className="text-muted-foreground">
                          {" "}
                          ({Object.entries(a.params)
                            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
                            .join(", ")})
                        </span>
                      )}
                    </p>
                    <p className="text-muted-foreground">{a.description}</p>
                    {a.draft && (
                      <div className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3">
                        <p className="text-xs text-muted-foreground">
                          Draft{a.draft.channel ? ` for ${a.draft.channel}` : ""}, exactly as it would go out
                        </p>
                        {a.tool === "publish_article" && <p className="text-xs font-medium">{destinationLine(process.env, a.draft.seo)}</p>}
                        <p className="font-medium">{a.draft.title}</p>
                        {a.draft.kind === "article" && a.draft.seo && (
                          <p className="text-xs text-muted-foreground">
                            Google shows: <span className="text-foreground">{a.draft.seo.seo_title}</span> · {a.draft.seo.meta_description}{" "}
                            · /{a.draft.seo.slug}
                          </p>
                        )}
                        {a.draft.kind === "article" && typeof a.draft.seo?.geo_score === "number" && (
                          <p className="text-xs text-muted-foreground">
                            GEO {a.draft.seo.geo_score}/100 · AEO {a.draft.seo.aeo_score}/100
                          </p>
                        )}
                        <p className="whitespace-pre-wrap">{a.draft.kind === "article" ? htmlToText(a.draft.body) : a.draft.body}</p>
                      </div>
                    )}
                    {a.reasoning && (
                      <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">Why:</span> {a.reasoning}
                      </p>
                    )}
                    {a.rule && <p className="font-medium text-attention">Held by rule: {a.rule}</p>}
                    {a.supervisor && (
                      <p className="text-xs text-muted-foreground">Department supervisor: {a.supervisor}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Waiting since {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <ApprovalButtons taskId={a.id} reviewers={a.reviewers} />
                  </div>
                </div>
              ))}
            </CardContent>
          </MotionCard>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {KPIS.map((kpi) => {
            const history = byMetric.get(kpi.metric) ?? [];
            const latest = history.at(-1);
            const weekAgo = history[Math.max(0, history.length - 8)];
            const delta = latest && weekAgo ? latest.value - weekAgo.value : null;
            const rising = delta !== null && delta >= 0;
            const positive = rising !== LOWER_IS_BETTER.has(kpi.metric);
            return (
              <MotionCard key={kpi.metric} size="sm" {...cardHover}>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs font-medium text-muted-foreground">
                    {kpi.label}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-end justify-between gap-2">
                    <KpiValue text={latest ? kpi.format(latest.value) : "No data"} />
                    {history.length > 1 && (
                      <div style={{ color: KPI_COLOR[KPIS.indexOf(kpi) % KPI_COLOR.length] }}>
                        <Sparkline values={history.map((h) => h.value)} />
                      </div>
                    )}
                  </div>
                  {delta !== null && (
                    <div
                      className={
                        "mt-1 flex items-center gap-1 text-xs font-medium tabular-nums " +
                        (positive ? "text-success" : "text-destructive")
                      }
                    >
                      {rising ? (
                        <TrendingUp className="size-3" aria-hidden />
                      ) : (
                        <TrendingDown className="size-3" aria-hidden />
                      )}
                      {rising ? "+" : "−"}
                      {kpi.format(Math.abs(delta))} / 7d
                    </div>
                  )}
                </CardContent>
              </MotionCard>
            );
          })}
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
            <Target className="size-5 text-primary" aria-hidden />
            Objectives
          </h2>
          <div className="flex flex-col gap-2">
            <NewObjectiveForm />
            {(objectives ?? []).map((o) => (
              <MotionCard
                key={o.id}
                size="sm"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                {...cardHover}
              >
                <CardContent className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">{o.text}</div>
                    <div className="text-sm text-muted-foreground">
                      target: {o.target_metric} → {o.target_value}
                      {o.deadline && ` by ${new Date(o.deadline).toLocaleDateString()}`}
                    </div>
                  </div>
                  <Badge variant={o.status === "active" ? "default" : "secondary"} className="capitalize">
                    {o.status}
                  </Badge>
                </CardContent>
              </MotionCard>
            ))}
            {!objectives?.length && (
              <p className="text-sm text-muted-foreground">No objectives yet.</p>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <Spectrum
            label="Recent tasks by department"
            counts={((tasks as unknown as Task[]) ?? []).reduce<Record<string, number>>((acc, t) => {
              acc[t.agent] = (acc[t.agent] ?? 0) + 1;
              return acc;
            }, {})}
          />
        <Tabs defaultValue="tasks">
          <TabsList>
            <TabsTrigger value="tasks" className="gap-1.5">
              <ListChecks className="size-4" aria-hidden />
              Task board
            </TabsTrigger>
            <TabsTrigger value="feed" className="gap-1.5">
              <Activity className="size-4" aria-hidden />
              Live feed
            </TabsTrigger>
            <TabsTrigger value="decisions" className="gap-1.5">
              <Scale className="size-4" aria-hidden />
              Decisions
            </TabsTrigger>
            <TabsTrigger value="documents" className="gap-1.5">
              <BookOpen className="size-4" aria-hidden />
              Documents
            </TabsTrigger>
            <TabsTrigger value="media" className="gap-1.5">
              <Megaphone className="size-4" aria-hidden />
              Media
            </TabsTrigger>
            <TabsTrigger value="database" className="gap-1.5">
              <Database className="size-4" aria-hidden />
              Database
            </TabsTrigger>
          </TabsList>
          <TabsContent value="tasks">
            <MotionPanel>
              <TaskTable tasks={(tasks as unknown as Task[]) ?? []} />
            </MotionPanel>
          </TabsContent>
          <TabsContent value="feed">
            <MotionPanel>
              <EventTable events={events ?? []} />
            </MotionPanel>
          </TabsContent>
          <TabsContent value="decisions">
            <MotionPanel>
              <DecisionLog items={decisionLog} />
            </MotionPanel>
          </TabsContent>
          <TabsContent value="documents">
            <MotionPanel>
              <AgentAssetsPanel mode="documents" showFilters />
            </MotionPanel>
          </TabsContent>
          <TabsContent value="media">
            <MotionPanel>
              <AgentAssetsPanel mode="media" showFilters />
            </MotionPanel>
          </TabsContent>
          <TabsContent value="database">
            <MotionPanel>
              <KnowledgeBase
                scope="company"
                title="Company database"
                description="Shared knowledge every agent (CEO, departments, bots) can retrieve. Files are converted to text, chunked, embedded and mapped into a knowledge graph."
              />
            </MotionPanel>
          </TabsContent>
        </Tabs>
        </section>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
            <Lightbulb className="size-5 text-warning" aria-hidden />
            Lessons
          </h2>
          <div className="flex flex-col gap-2">
            {(lessons ?? []).map((l) => (
              <MotionCard
                key={l.id}
                size="sm"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                {...cardHover}
              >
                <CardContent className="flex items-center justify-between gap-4">
                  <div>
                    <AgentChip agent={l.agent} className="mr-2 text-xs" />
                    {l.text}
                  </div>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {Math.round(l.confidence * 100)}%
                  </Badge>
                </CardContent>
              </MotionCard>
            ))}
            {!lessons?.length && (
              <p className="text-sm text-muted-foreground">
                No lessons yet. They get distilled once a task&apos;s predicted effect can be
                compared against what actually happened.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function TaskTable({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) {
    return (
      <p className="py-6 text-sm text-muted-foreground">
        No tasks yet. Set an objective above and the CEO will plan the work.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Agent</TableHead>
          <TableHead>Description</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Created</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <AnimatePresence initial={false}>
          {tasks.map((t) => (
            <MotionRow key={t.id} {...rowMotion}>
              <TableCell>
                {t.agent === "human" ? (
                  <span>
                    <AgentChip agent="human" name={t.team_members?.name ?? "Unassigned"} />
                    <span className="block pl-3.5 text-xs text-muted-foreground">person</span>
                  </span>
                ) : (
                  <AgentChip agent={t.agent} />
                )}
              </TableCell>
              <TableCell className="max-w-md min-w-64 whitespace-normal">{t.description}</TableCell>
              <TableCell>
                <Badge
                  {...(TASK_BADGE[t.status] ?? { variant: "secondary" as const })}
                  className={
                    (TASK_BADGE[t.status]?.className ?? "") +
                    " inline-flex items-center gap-1.5"
                  }
                >
                  {t.status === "running" && (
                    <PulseDot className="size-1.5 shrink-0 rounded-full bg-primary" />
                  )}
                  {t.status.replace("_", " ")}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {new Date(t.created_at).toLocaleString()}
              </TableCell>
              <TableCell>
                {t.status === "queued" &&
                  (t.agent === "human" ? <CompleteTaskButtons taskId={t.id} /> : <RunTaskButton taskId={t.id} />)}
                {t.status === "needs_approval" && <ApprovalButtons taskId={t.id} />}
              </TableCell>
            </MotionRow>
          ))}
        </AnimatePresence>
      </TableBody>
    </Table>
  );
}

function DecisionLog({ items }: { items: Decision[] }) {
  if (!items.length) {
    return (
      <p className="py-6 text-sm text-muted-foreground">
        No decisions yet. They appear when the CEO plans an objective or you approve, reject or accept a
        recommendation.
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y">
      {items.map((d) => (
        <li key={d.id} className="flex flex-col gap-1 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {d.who === "You" ? <Badge>You</Badge> : <AgentChip agent={d.who === "CEO" ? "ceo" : d.who} />}
            <span className="font-medium">{d.what}</span>
          </div>
          {d.why && <p className="text-muted-foreground">{d.why}</p>}
          {d.alternatives.length > 0 && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium">Rejected:</span>{" "}
              {d.alternatives.map((a) => `${a.option} (${a.why_not})`).join("; ")}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {new Date(d.when).toLocaleString()}
            {d.reviewAt && ` · review by ${new Date(d.reviewAt).toLocaleDateString()}`}
          </p>
        </li>
      ))}
    </ul>
  );
}

function EventTable({ events }: { events: Event[] }) {
  if (!events.length) {
    return <p className="py-6 text-sm text-muted-foreground">No events yet.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Agent</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Payload</TableHead>
          <TableHead>When</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <AnimatePresence initial={false}>
          {events.map((e) => {
            const gateFailed = e.type === "publish_gate" && (e.payload as { passed?: boolean })?.passed === false;
            const { icon: Icon, className } = EVENT_ICON[gateFailed ? "publish_gate_failed" : e.type] ?? DEFAULT_EVENT_ICON;
            return (
              <MotionRow key={e.id} {...rowMotion}>
                <TableCell>
                  <AgentChip agent={e.agent} />
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className={`size-3.5 shrink-0 ${className}`} aria-hidden />
                    {e.type.replaceAll("_", " ")}
                  </span>
                </TableCell>
                <TableCell className="max-w-md whitespace-normal text-muted-foreground">
                  <details>
                    <summary className="cursor-pointer">{eventSummary(e.payload) || "No details"}</summary>
                    <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
                      {JSON.stringify(e.payload, null, 2)}
                    </pre>
                  </details>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(e.created_at).toLocaleString()}
                </TableCell>
              </MotionRow>
            );
          })}
        </AnimatePresence>
      </TableBody>
    </Table>
  );
}


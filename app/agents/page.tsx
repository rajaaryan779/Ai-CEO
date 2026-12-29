import Link from "next/link";
import { ArrowRight, ChevronRight, Lightbulb } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_ROSTER, EXECUTIVE_ROSTER, workState, type RosterAgent } from "@/lib/agents/roster";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MotionCard, cardHover } from "@/components/motion-card";
import { Sparkline } from "@/components/sparkline";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { RunExecutivesButton } from "@/components/run-executives-button";
import { AcceptRecommendationButton } from "@/components/accept-recommendation-button";
import { AgentIcon, AgentStatus } from "@/components/agent-chip";
import { departmentFor } from "@/lib/agents/recommendations";
import { supervisorOf, teamFor } from "@/lib/team";
import { usageByAgent, type UsageEvent } from "@/lib/agents/usage";
import { USAGE_PERIODS, UsageTable, type UsagePeriod } from "@/components/usage-table";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

type Finding = { title: string; detail: string; severity: "info" | "warning" | "critical" };
type Recommendation = { action: string; owner: string; why: string; task_id?: string };
type ReportRow = {
  id: string;
  agent: string;
  headline: string;
  summary: string;
  body: { findings?: Finding[]; recommendations?: Recommendation[] };
  created_at: string;
};

const SEVERITY: Record<Finding["severity"], { dot: string; text: string }> = {
  critical: { dot: "bg-destructive", text: "text-destructive" },
  warning: { dot: "bg-amber-500", text: "text-warning" },
  info: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
};

type Outcome = { score: number; created_at: string; tasks: { agent: string } };
type AgentEvent = { agent: string | null; type: string; payload: Record<string, unknown>; created_at: string };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function AgentsPage(props: PageProps<"/agents">) {
  await requirePageSession();
  const requested = (await props.searchParams).usage;
  const period: UsagePeriod = USAGE_PERIODS.some((p) => p.key === requested) ? (requested as UsagePeriod) : "today";
  const supabase = getSupabase();

  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) {
    return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;
  }

  // ponytail: spend and last-active come from the newest 2000 events, not a
  // SQL aggregate. Move to a view/rpc once the event log outgrows that.
  const [{ data: tasks }, { data: outcomes }, { data: events }, { data: lessons }, { data: reports }] = await Promise.all([
    supabase
      .from("tasks")
      .select("agent, status, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id),
    supabase
      .from("outcomes")
      .select("score, created_at, tasks!inner(agent, objectives!inner(business_id))")
      .eq("tasks.objectives.business_id", business.id)
      .or("expected_effect->>kind.is.null,expected_effect->>kind.neq.tool_run") // accuracy = predictions only, not pass/fail tool runs
      .order("created_at", { ascending: true }),
    supabase
      .from("events")
      .select("agent, type, payload, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase.from("lessons").select("agent, text, confidence").order("confidence", { ascending: false }),
    supabase
      .from("reports")
      .select("id, agent, headline, summary, body, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const team = await teamFor(business.id);

  // AI usage for the chosen period (llm_call events carry tokens, model and cost).
  // ponytail: "today" starts at the server's midnight, like the daily budget; use the business time zone once profiles store one.
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const since = period === "today" ? midnight : period === "7d" ? new Date(now.getTime() - 7 * 864e5) : new Date(0);
  const { data: usageEvents } = await supabase
    .from("events")
    .select("agent, created_at, payload")
    .eq("business_id", business.id)
    .eq("type", "llm_call")
    .gte("created_at", since.toISOString())
    .limit(10000);
  const usage = usageByAgent((usageEvents ?? []) as UsageEvent[]);
  const allTasks = tasks ?? [];
  const allEvents = (events ?? []) as AgentEvent[];
  const allOutcomes = (outcomes ?? []) as unknown as Outcome[];
  const allReports = (reports ?? []) as ReportRow[];

  const statsOf = (agent: RosterAgent) => {
    const mine = allTasks.filter((t) => t.agent === agent.id);
    const done = mine.filter((t) => t.status === "done").length;
    const failed = mine.filter((t) => t.status === "failed").length;
    const scores = allOutcomes.filter((o) => o.tasks.agent === agent.id).map((o) => Number(o.score));
    const own = allEvents.filter((e) => e.agent === agent.id);
    const agentLessons = (lessons ?? []).filter((l) => l.agent === agent.id);
    return {
      ...agent,
      ...workState(allTasks, agent.id),
      total: mine.length,
      done,
      successRate: done + failed ? done / (done + failed) : null,
      scores,
      avgScore: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      spend: own.filter((e) => e.type === "llm_call").reduce((sum, e) => sum + Number(e.payload.cost_usd ?? 0), 0),
      plans: own.filter((e) => e.type === "plan_created").length,
      replans: own.filter((e) => e.type === "replan_triggered").length,
      lastActive: own[0]?.created_at ?? null,
      topLesson: agentLessons[0] ?? null,
      lessonCount: agentLessons.length,
      supervisor: supervisorOf(team, agent.id)?.name ?? null,
      report: allReports.find((r) => r.agent === agent.id) ?? null,
    };
  };

  const executives = EXECUTIVE_ROSTER.map(statsOf);
  const departments = DEPARTMENT_ROSTER.map(statsOf);
  const everyone = [...executives, ...departments];
  const totalSpend = everyone.reduce((sum, s) => sum + s.spend, 0);
  const totalDone = everyone.reduce((sum, s) => sum + s.done, 0);
  const working = everyone.filter((s) => s.running).length;
  const waiting = everyone.filter((s) => s.awaiting).length;

  const renderExecutive = (s: (typeof executives)[number], i: number) => {
    const isCeo = s.id === "ceo";
    const findings = s.report?.body.findings?.slice(0, 3) ?? [];
    const recommendations = s.report?.body.recommendations?.slice(0, 3) ?? [];
    return (
      <MotionCard
        key={s.id}
        id={s.id}
        className="h-full scroll-mt-24"
        style={{ "--i": i } as React.CSSProperties}
        {...cardHover}
      >
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <Link href={`/agents/${s.id}`} className="group/open flex min-w-0 items-center gap-2.5 rounded-lg">
            <AgentIcon agent={s.id} icon={s.icon} working={s.running > 0} />
            <div className="min-w-0">
              <CardTitle className="truncate text-base underline-offset-4 group-hover/open:underline">{s.name}</CardTitle>
              <p className="truncate text-xs text-muted-foreground">
                {isCeo
                  ? s.lastActive
                    ? `active ${when(s.lastActive)}`
                    : "no activity yet"
                  : s.report
                    ? `reviewed ${when(s.report.created_at)}`
                    : "no review yet"}
              </p>
            </div>
          </Link>
          {isCeo ? (
            <AgentStatus running={s.running} awaiting={s.awaiting} queued={s.queued} />
          ) : (
            <Badge variant="secondary" className="shrink-0 tabular-nums">
              ${s.spend.toFixed(2)}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-3">
          <p className="line-clamp-2 text-sm text-muted-foreground">{s.role}</p>

          {isCeo ? (
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Plans" value={String(s.plans)} />
              <Stat label="Replans" value={String(s.replans)} />
              <Stat label="Spend" value={`$${s.spend.toFixed(2)}`} />
            </dl>
          ) : s.report ? (
            <p className="line-clamp-3 text-sm font-medium">{s.report.headline}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Run an executive review to get the first report.</p>
          )}

          <div className="mt-auto border-t pt-3 text-sm">
            {isCeo ? (
              <p className="text-muted-foreground">Learns through the departments&apos; lessons.</p>
            ) : s.report ? (
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-primary [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="size-4 transition-transform duration-150 group-open:rotate-90" aria-hidden />
                  View report
                  {findings.length > 0 && <span className="text-muted-foreground"> · {findings.length} findings</span>}
                </summary>
                <div className="mt-3 flex flex-col gap-3">
                  <p className="text-muted-foreground">{s.report.summary}</p>
                  {findings.length > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      {findings.map((f, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className={`mt-1.5 size-2 shrink-0 rounded-full ${SEVERITY[f.severity]?.dot ?? SEVERITY.info.dot}`} />
                          <span>
                            <span className={`font-medium ${SEVERITY[f.severity]?.text ?? ""}`}>{f.title}</span>
                            <span className="text-muted-foreground"> {f.detail}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {recommendations.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <p className="font-semibold">Recommends</p>
                      {recommendations.map((r, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                          <div className="flex flex-col gap-1">
                            <span>
                              {r.action} <span className="text-xs text-muted-foreground">({r.owner.replaceAll("_", " ")})</span>
                            </span>
                            {r.task_id ? (
                              <Badge variant="secondary" className="w-fit text-xs">
                                task created
                              </Badge>
                            ) : (
                              departmentFor(r.owner) && <AcceptRecommendationButton reportId={s.report!.id} index={i} owner={r.owner} />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            ) : (
              <p className="text-muted-foreground">No report yet.</p>
            )}
          </div>
        </CardContent>
      </MotionCard>
    );
  };

  const renderDepartment = (s: (typeof departments)[number], i: number) => (
    <MotionCard
      key={s.id}
      id={s.id}
      className="h-full scroll-mt-24"
      style={{ "--i": i } as React.CSSProperties}
      {...cardHover}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <Link href={`/agents/${s.id}`} className="group/open flex min-w-0 items-center gap-2.5 rounded-lg">
          <AgentIcon agent={s.id} icon={s.icon} working={s.running > 0} />
          <div className="min-w-0">
            <CardTitle className="truncate text-base underline-offset-4 group-hover/open:underline">{s.name}</CardTitle>
            <p className="truncate text-xs text-muted-foreground">
              {s.lastActive ? `active ${when(s.lastActive)}` : "no activity yet"}
            </p>
          </div>
        </Link>
        <AgentStatus running={s.running} awaiting={s.awaiting} queued={s.queued} />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="line-clamp-2 text-sm text-muted-foreground">{s.role}</p>
          <p className="truncate text-xs text-muted-foreground">
            Supervisor: {s.supervisor ?? <span className="italic">none yet</span>}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          <Stat label="Tasks done" value={`${s.done} / ${s.total}`} />
          <Stat label="Success" value={s.successRate === null ? "No data" : `${Math.round(s.successRate * 100)}%`} />
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Accuracy</dt>
            <dd className="flex items-center gap-1.5">
              <span className="text-base font-semibold tabular-nums">
                {s.avgScore === null ? "No data" : `${Math.round(s.avgScore * 100)}%`}
              </span>
              {s.scores.length > 1 && (
                <span className="text-indigo-600 dark:text-indigo-400">
                  <Sparkline values={s.scores} width={44} height={16} />
                </span>
              )}
            </dd>
          </div>
          <Stat label="Spend" value={`$${s.spend.toFixed(2)}`} />
        </dl>

        <div className="mt-auto border-t pt-3 text-sm">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-primary [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-4 transition-transform duration-150 group-open:rotate-90" aria-hidden />
              {s.tools.length} tools{s.lessonCount > 0 && ` · ${s.lessonCount} lesson${s.lessonCount === 1 ? "" : "s"}`}
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-wrap gap-1">
                {s.tools.map((tool) => (
                  <Badge key={tool} variant="outline" className="font-mono text-[11px] font-normal">
                    {tool}
                  </Badge>
                ))}
              </div>
              {s.topLesson ? (
                <div className="flex items-start gap-2">
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                  <p className="text-muted-foreground">
                    {s.topLesson.text}{" "}
                    <span className="font-mono text-xs">({Math.round(s.topLesson.confidence * 100)}% sure)</span>
                  </p>
                </div>
              ) : (
                <p className="text-muted-foreground">No lessons yet.</p>
              )}
            </div>
          </details>
        </div>
      </CardContent>
    </MotionCard>
  );

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/agents" />

      <div data-page className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Agents</h1>
          <p className="text-sm text-muted-foreground">
            {everyone.length} agents, {working} working right now and {waiting} waiting on you. Together they have finished{" "}
            {totalDone} tasks for ${totalSpend.toFixed(2)} in model calls.
          </p>
        </header>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Executive team</h2>
            <RunExecutivesButton />
          </div>
          <div data-stagger className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{executives.map(renderExecutive)}</div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Departments</h2>
          <div data-stagger className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {departments.map(renderDepartment)}
          </div>
        </section>

        <UsageTable rows={usage.rows} totals={usage.totals} period={period} basePath="/agents" />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

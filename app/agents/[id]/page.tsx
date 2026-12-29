import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { ROSTER, workState } from "@/lib/agents/roster";
import { departmentDef, DEPARTMENT_IDS } from "@/lib/agents/registry";
import { departmentFor } from "@/lib/agents/recommendations";
import { mcpToolName, servesDepartment } from "@/lib/mcp/names";
import { supervisorOf, teamFor } from "@/lib/team";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkline } from "@/components/sparkline";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { AgentIcon, AgentStatus } from "@/components/agent-chip";
import { AgentCredentialsCard } from "@/components/agent-credentials-card";
import { AgentAssetsPanel } from "@/components/agent-assets-panel";
import { KnowledgeBase } from "@/components/knowledge/knowledge-base";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { MarketingOffice } from "@/components/marketing-office";
import { AcceptRecommendationButton } from "@/components/accept-recommendation-button";
import { CeoConnections } from "@/components/ceo-connections";
import { CeoDesk } from "@/components/ceo-desk";
import { RunExecutivesButton } from "@/components/run-executives-button";
import { formatTokens } from "@/lib/agents/usage";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

type Finding = { title: string; detail: string; severity: "info" | "warning" | "critical" };
type Recommendation = { action: string; owner: string; why: string; task_id?: string };
type Report = {
  id: string;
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

const TASK_STATUS: Record<string, { label: string; className: string }> = {
  done: { label: "done", className: "bg-success/10 text-success" },
  failed: { label: "failed", className: "bg-destructive/10 text-destructive" },
  needs_approval: { label: "needs your approval", className: "bg-attention-soft text-attention" },
  running: { label: "working", className: "bg-primary-soft text-primary" },
  queued: { label: "queued", className: "bg-muted text-muted-foreground" },
};

// Plain words for the event log, so the activity list reads like a diary.
const EVENT_WORDS: Record<string, string> = {
  plan_created: "Made a plan",
  replan_triggered: "Replanned after a miss",
  ceo_review_started: "Started reading a goal's results",
  ceo_review: "Reviewed a goal",
  ceo_review_failed: "Could not review a goal",
  department_report_to_ceo: "Reported to the CEO",
  tool_chosen: "Picked a tool",
  policy_decision: "Checked the rules",
  tool_result: "Finished a task",
  approval_needed: "Asked for approval",
  approval_approved: "Approval granted",
  approval_rejected: "Approval rejected",
  approval_expired: "Approval timed out",
  agent_error: "Hit an error",
  budget_blocked: "Stopped by the budget",
  knowledge_used: "Read company documents",
  llm_call: "Used the model",
  report_created: "Wrote a report",
  outcome_evaluated: "Checked a result against its forecast",
  lesson_learned: "Learned a lesson",
  publish_gate: "Ran the publish check",
  mcp_call: "Used a connected tool",
  kpi_simulated: "Moved a KPI (simulated data)",
  kpi_ingested: "Received real KPI data",
  recommendation_accepted: "Recommendation turned into a task",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function AgentPage(props: PageProps<"/agents/[id]">) {
  await requirePageSession();
  const { id } = await props.params;
  const agent = ROSTER.find((a) => a.id === id);
  if (!agent) notFound();

  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [{ data: allTasks }, { data: recent }, { data: outcomes }, { data: events }, { data: lessons }, { data: reports }, team] =
    await Promise.all([
      supabase.from("tasks").select("status, objectives!inner(business_id)").eq("objectives.business_id", business.id).eq("agent", id),
      supabase
        .from("tasks")
        .select("id, description, status, created_at, result, objectives!inner(business_id, text)")
        .eq("objectives.business_id", business.id)
        .eq("agent", id)
        .order("created_at", { ascending: false })
        .limit(15),
      supabase
        .from("outcomes")
        .select("score, created_at, tasks!inner(agent, objectives!inner(business_id))")
        .eq("tasks.agent", id)
        .eq("tasks.objectives.business_id", business.id)
        .or("expected_effect->>kind.is.null,expected_effect->>kind.neq.tool_run") // accuracy = predictions only, not pass/fail tool runs
        .order("created_at", { ascending: true }),
      supabase
        .from("events")
        .select("id, type, payload, created_at")
        .eq("business_id", business.id)
        .eq("agent", id)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase.from("lessons").select("text, confidence, source").eq("agent", id).order("confidence", { ascending: false }),
      id !== "ceo"
        ? supabase
            .from("reports")
            .select("id, headline, summary, body, created_at")
            .eq("business_id", business.id)
            .eq("agent", id)
            .order("created_at", { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] as Report[] }),
      teamFor(business.id),
    ]);

  const statuses = (allTasks ?? []).map((t) => ({ agent: id, status: t.status as string }));
  const state = workState(statuses, id);
  const done = statuses.filter((t) => t.status === "done").length;
  const failed = statuses.filter((t) => t.status === "failed").length;
  const scores = (outcomes ?? []).map((o) => Number(o.score));
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const log = events ?? [];
  const spend = log.filter((e) => e.type === "llm_call").reduce((s, e) => s + Number((e.payload as { cost_usd?: number }).cost_usd ?? 0), 0);
  const tokens = log
    .filter((e) => e.type === "llm_call")
    .reduce((s, e) => s + (Number((e.payload as { total_tokens?: number }).total_tokens ?? 0) || 0), 0);
  const activity = log.filter((e) => e.type !== "llm_call").slice(0, 12);
  const supervisor = supervisorOf(team, id)?.name ?? null;
  const allReports = (reports ?? []) as Report[];
  const latest = allReports[0] ?? null;
  const isDepartment = (DEPARTMENT_IDS as readonly string[]).includes(id);
  const tools = isDepartment ? Object.entries(departmentDef(id as (typeof DEPARTMENT_IDS)[number]).tools) : [];
  // Tools from connected MCP servers this department may use (Connections page).
  const { data: mcpServers } = isDepartment
    ? await supabase
        .from("mcp_servers")
        .select("name, departments, mcp_tools(name, permission)")
        .eq("business_id", business.id)
        .eq("status", "ok")
    : { data: [] };
  const mcpTools = (mcpServers ?? [])
    .filter((s) => servesDepartment(s.departments ?? [], id))
    .flatMap((s) => (s.mcp_tools ?? []).map((t) => ({ name: mcpToolName(s.name, t.name), permission: t.permission as string })));
  const mcpNames = (mcpServers ?? []).filter((s) => servesDepartment(s.departments ?? [], id)).map((s) => s.name as string);

  const [claimsRes, gapsRes, contentRes] =
    id === "marketing"
      ? await Promise.all([
          supabase.from("claims_library").select("id", { count: "exact", head: true }).eq("business_id", business.id),
          supabase.from("market_gaps").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("status", "open"),
          supabase
            .from("content_items")
            .select("id, title, kind, channel, status, created_at")
            .eq("business_id", business.id)
            .order("created_at", { ascending: false })
            .limit(8),
        ])
      : [{ count: 0 }, { count: 0 }, { data: [] }];
  const MCP_PERMISSION: Record<string, string> = { approval: "needs your approval", allowed: "allowed", blocked: "blocked" };

  const chatName = id === "marketing" ? "Marketing Head" : id === "ceo" ? "AI CEO" : agent.name;

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/agents" />

      <div data-page className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-5">
          <Link href="/agents" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden />
            All agents
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <AgentIcon agent={id} icon={agent.icon} working={state.running > 0} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl sm:text-4xl">{agent.name}</h1>
                <AgentStatus {...state} />
              </div>
              <p className="text-muted-foreground">{agent.role}</p>
            </div>
            {agent.executive && id !== "ceo" && <RunExecutivesButton />}
            {id === "marketing" && (
              <RunExecutivesButton
                endpoint="/api/marketing/review"
                label="Run weekly review"
                started="Started. The review appears here in about a minute."
              />
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {isDepartment && <>Supervised by {supervisor ?? "nobody yet (add someone on the Team page)"}. </>}
            {log[0] ? `Last active ${when(log[0].created_at)}.` : "No activity yet."}
          </p>
        </header>

        <AgentCredentialsCard agentKey={id} agentName={chatName} />

        {id === "ceo" && (
          <>
            <CeoDesk businessId={business.id} paused={business.status === "paused"} />
            <CeoConnections businessId={business.id} />
          </>
        )}

        <AgentAssetsPanel
          mode="both"
          fixedDepartment={id === "marketing" || id === "sales" ? id : undefined}
          fixedAgentKey={id === "ceo" ? undefined : id}
          showFilters={id === "ceo" || id === "marketing"}
          allowAskAgent
          chat={{
            agentKey: id,
            agentName: chatName,
            canDelegateToBots: id === "marketing",
            botOptions: id === "marketing" ? MARKETING_BOTS.map((b) => ({ id: b.id, name: b.name })) : [],
          }}
        />

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {id === "ceo" ? (
            <>
              <Stat label="Plans made" value={String(log.filter((e) => e.type === "plan_created").length)} />
              <Stat label="Replans" value={String(log.filter((e) => e.type === "replan_triggered").length)} />
            </>
          ) : agent.executive ? (
            <>
              <Stat label="Reviews written" value={String(allReports.length)} />
              <Stat label="Last review" value={latest ? when(latest.created_at) : "None yet"} />
            </>
          ) : (
            <>
              <Stat label="Tasks done" value={`${done} of ${statuses.length}`} />
              <Stat label="Success rate" value={done + failed ? `${Math.round((done / (done + failed)) * 100)}%` : "No data"} />
            </>
          )}
          <div className="flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">Forecast accuracy</dt>
            <dd className="flex items-center gap-2">
              <span className="text-xl font-semibold tabular-nums">{avg === null ? "No data" : `${Math.round(avg * 100)}%`}</span>
              {scores.length > 1 && (
                <span className="text-indigo-600 dark:text-indigo-400">
                  <Sparkline values={scores} width={64} height={20} />
                </span>
              )}
            </dd>
          </div>
          <Stat label="Model spend" value={`$${spend.toFixed(2)}`} sub={tokens ? `${formatTokens(tokens)} tokens` : undefined} />
        </dl>

        {id === "ceo" ? (
          <KnowledgeBase
            scope="company"
            title="Company database"
            description="What the CEO plans from. Every agent reads it too."
          />
        ) : (
          <KnowledgeBase
            scope="agent"
            agentKey={id}
            title={`${agent.name} knowledge base`}
            description="Private to this agent, on top of the company database and its department's database."
          />
        )}

        {id === "marketing" && (
          <MarketingOffice
            isWorking={state.running > 0}
            pendingApprovals={state.awaiting}
            queuedTasks={state.queued}
            claimsCount={claimsRes.count ?? 0}
            gapsCount={gapsRes.count ?? 0}
            contentItems={(contentRes.data ?? []) as Array<{ id: string; title: string; kind: string; channel: string; status: string; created_at: string }>}
            mcpNames={mcpNames}
          />
        )}

        {latest && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Latest review, {when(latest.created_at)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <p className="text-base font-medium">{latest.headline}</p>
              <p className="text-muted-foreground">{latest.summary}</p>
              {(latest.body.findings ?? []).length > 0 && (
                <ul className="flex flex-col gap-2">
                  {(latest.body.findings ?? []).map((f, i) => (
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
              {(latest.body.recommendations ?? []).length > 0 && (
                <div className="flex flex-col gap-2 border-t pt-4">
                  <p className="font-semibold">Recommends</p>
                  {(latest.body.recommendations ?? []).map((r, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                      <div className="flex flex-col gap-1">
                        <span>
                          {r.action} <span className="text-xs text-muted-foreground">({r.owner.replaceAll("_", " ")})</span>
                        </span>
                        {r.why && <span className="text-xs text-muted-foreground">{r.why}</span>}
                        {r.task_id ? (
                          <Badge variant="secondary" className="w-fit text-xs">
                            task created
                          </Badge>
                        ) : (
                          departmentFor(r.owner) && <AcceptRecommendationButton reportId={latest.id} index={i} owner={r.owner} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {allReports.length > 1 && (
                <div className="flex flex-col gap-1.5 border-t pt-4">
                  <p className="font-semibold">Earlier reviews</p>
                  {allReports.slice(1).map((r) => (
                    <p key={r.id} className="text-muted-foreground">
                      <span className="tabular-nums">{when(r.created_at)}</span>: {r.headline}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          {id !== "ceo" && (
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Recent tasks</CardTitle>
            </CardHeader>
            <CardContent>
              {(recent ?? []).length ? (
                <ul className="flex flex-col divide-y">
                  {(recent ?? []).map((t) => {
                    const st = TASK_STATUS[t.status] ?? TASK_STATUS.queued;
                    const goal = (t.objectives as unknown as { text: string }).text;
                    const summary = (t.result as { summary?: string } | null)?.summary;
                    return (
                      <li key={t.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-sm">{t.description}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${st.className}`}>{st.label}</span>
                        </div>
                        {summary && <span className="line-clamp-2 text-xs text-muted-foreground">{summary}</span>}
                        <span className="text-xs text-muted-foreground">
                          For &ldquo;{goal}&rdquo;, {when(t.created_at)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {agent.executive
                    ? "Executives review the company instead of taking tasks."
                    : "No tasks yet. Set a goal on the Overview and the CEO will hand this team work."}
                </p>
              )}
            </CardContent>
          </Card>
          )}

          <Card className={id === "ceo" ? "lg:col-span-5" : "lg:col-span-2"}>
            <CardHeader>
              <CardTitle className="text-base">Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length ? (
                <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
                  {activity.map((e) => (
                    <li key={e.id} className="relative text-sm">
                      <span aria-hidden className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-primary/70 ring-4 ring-card" />
                      <span className="block">{EVENT_WORDS[e.type] ?? e.type.replaceAll("_", " ")}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{when(e.created_at)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing logged yet.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {tools.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">What it can do</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-3">
                  {tools.map(([name, tool]) => (
                    <li key={name} className="flex flex-col gap-0.5">
                      <code className="w-fit rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{name}</code>
                      <span className="text-xs text-muted-foreground">Needs {tool.params}</span>
                    </li>
                  ))}
                  {mcpTools.map((t) => (
                    <li key={t.name} className="flex flex-col gap-0.5">
                      <code className="w-fit rounded bg-muted px-1.5 py-0.5 font-mono text-xs break-all">{t.name}</code>
                      <span className="text-xs text-muted-foreground">
                        Connected tool, {MCP_PERMISSION[t.permission] ?? t.permission} (
                        <Link href="/connections" className="text-primary underline-offset-4 hover:underline">
                          Connections
                        </Link>
                        )
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card className={tools.length ? "" : "lg:col-span-2"}>
            <CardHeader>
              <CardTitle className="text-base">What it has learned</CardTitle>
            </CardHeader>
            <CardContent>
              {(lessons ?? []).length ? (
                <ul className="flex flex-col gap-3">
                  {(lessons ?? []).map((l, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                      <span>
                        {l.text} <span className="text-xs text-muted-foreground">({Math.round(Number(l.confidence) * 100)}% sure)</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {id === "ceo" ? "The CEO learns through the departments' lessons." : "No lessons yet. They come from comparing results with forecasts."}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      {sub && <dd className="text-xs text-muted-foreground tabular-nums">{sub}</dd>}
    </div>
  );
}

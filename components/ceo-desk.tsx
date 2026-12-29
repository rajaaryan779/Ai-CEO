import Link from "next/link";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_ROSTER } from "@/lib/agents/roster";
import { departmentLoads, taskResultText, type DepartmentLoad } from "@/lib/agents/ceo-loop";
import { KPIS } from "@/lib/kpis/metrics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AgentChip } from "@/components/agent-chip";
import { CeoGoalForm } from "@/components/ceo-goal-form";
import { CeoAnswerForm } from "@/components/ceo-answer-form";
import { RunTaskButton } from "@/components/run-task-button";

type Task = { id: string; agent: string; description: string; status: string; result: { summary: string | null; reason: string | null }; created_at: string; objective_id: string };
type Goal = { id: string; text: string; kind: string; status: string; target_metric: string; target_value: number; created_at: string };
type Review = {
  objective_id: string;
  outcome?: "met" | "continue" | "ask_founder";
  summary?: string;
  question?: string | null;
  reason?: string;
  lagging?: { area: string; issue: string; fix: string }[];
};

const STATUS: Record<string, { label: string; className: string }> = {
  done: { label: "done", className: "bg-success/10 text-success" },
  failed: { label: "failed", className: "bg-destructive/10 text-destructive" },
  needs_approval: { label: "needs your approval", className: "bg-attention-soft text-attention" },
  running: { label: "working", className: "bg-primary-soft text-primary" },
  queued: { label: "queued", className: "bg-muted text-muted-foreground" },
};
const OUTCOME = { met: "Goal met", continue: "Sent the next round", ask_founder: "Needs you" } as const;

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// The CEO's desk: hand it a goal, see who got what, what came back, and where things lag.
export async function CeoDesk({ businessId, paused }: { businessId: string; paused: boolean }) {
  const supabase = getSupabase();
  const [{ data: goalRows }, { data: taskRows }, { data: reports }, { data: reviewRows }] = await Promise.all([
    supabase
      .from("objectives")
      .select("id, text, kind, status, target_metric, target_value, created_at")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
    supabase
      .from("tasks")
      // Only the result's one-line text: a full result can hold a whole report.
      .select("id, agent, description, status, summary:result->>summary, reason:result->>reason, created_at, objective_id, objectives!inner(business_id)")
      .eq("objectives.business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("events")
      .select("id, agent, ok:payload->ok, summary:payload->>summary, created_at")
      .eq("business_id", businessId)
      .eq("type", "department_report_to_ceo")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("events")
      .select("payload, created_at")
      .eq("business_id", businessId)
      .in("type", ["ceo_review", "ceo_review_failed"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const goals = (goalRows ?? []) as Goal[];
  const tasks: Task[] = (taskRows ?? []).map(({ summary, reason, ...t }) => ({ ...t, result: { summary, reason } }));
  const latestReview = new Map<string, Review & { created_at: string }>();
  for (const e of reviewRows ?? []) {
    const r = e.payload as Review;
    if (!latestReview.has(r.objective_id)) latestReview.set(r.objective_id, { ...r, created_at: e.created_at });
  }

  const loads = departmentLoads(tasks);
  const departments: DepartmentLoad[] = DEPARTMENT_ROSTER.map(
    (d) => loads.find((l) => l.agent === d.id) ?? { agent: d.id, done: 0, failed: 0, open: 0, awaiting: 0, reason: null },
  );
  const active = goals.filter((g) => g.status === "active");
  const lagging = active.flatMap((g) => (latestReview.get(g.id)?.lagging ?? []).map((l) => ({ ...l, goal: g.text })));

  return (
    <section className="flex flex-col gap-6" aria-label="CEO desk">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Give the CEO a goal</CardTitle>
          <p className="text-sm text-muted-foreground">
            It splits the goal into tasks, hands them to the departments, reads their reports, then closes the goal, sends the next
            round or asks you.
          </p>
        </CardHeader>
        <CardContent>
          <CeoGoalForm paused={paused} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Where we are lagging</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <ul className="flex flex-col gap-3">
              {departments.map((d) => (
                <li key={d.agent} className="flex flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <AgentChip agent={d.agent} />
                    <span className="text-muted-foreground tabular-nums">
                      {d.done} done, {d.open} open
                      {d.awaiting > 0 && <span className="text-attention">, {d.awaiting} waiting on you</span>}
                      {d.failed > 0 && <span className="text-destructive">, {d.failed} failed</span>}
                    </span>
                  </span>
                  {d.reason && <span className="text-xs text-muted-foreground">Latest failure: {d.reason}</span>}
                </li>
              ))}
            </ul>
            {lagging.length > 0 ? (
              <ul className="flex flex-col gap-3 border-t pt-4">
                {lagging.slice(0, 6).map((l, i) => (
                  <li key={i} className="flex flex-col gap-0.5">
                    <span>
                      <span className="font-medium">{l.area}:</span> {l.issue}
                    </span>
                    <span className="text-xs text-muted-foreground">Fix: {l.fix}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t pt-4 text-muted-foreground">The CEO names what holds a goal back when it reviews one.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reports from departments</CardTitle>
          </CardHeader>
          <CardContent>
            {reports?.length ? (
              <ul className="flex flex-col gap-3 text-sm">
                {reports.map((r) => (
                    <li key={r.id} className="flex flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-x-3">
                        <AgentChip agent={r.agent} />
                        {r.ok === false && <span className="text-xs font-medium text-destructive">failed</span>}
                        <span className="text-xs text-muted-foreground tabular-nums">{when(r.created_at)}</span>
                      </span>
                      <span className="line-clamp-2 text-muted-foreground">{r.summary}</span>
                    </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No reports yet. Each department reports here when a task ends.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Goals and who is on them</h2>
        {!goals.length && <p className="text-sm text-muted-foreground">No goals yet. Give the CEO its first one above.</p>}
        {goals.slice(0, 10).map((g) => (
          <GoalCard key={g.id} goal={g} tasks={tasks.filter((t) => t.objective_id === g.id)} review={latestReview.get(g.id) ?? null} />
        ))}
      </div>
    </section>
  );
}

function GoalCard({ goal, tasks, review }: { goal: Goal; tasks: Task[]; review: (Review & { created_at: string }) | null }) {
  const kpi = KPIS.find((k) => k.metric === goal.target_metric);
  // Standing buckets for one-off work; there is no goal in them to review.
  const bucket = goal.kind !== "goal" || goal.target_metric === "tasks_completed";
  const agents = [...new Set(tasks.map((t) => t.agent))];
  const finished = tasks.filter((t) => t.status === "done" || t.status === "failed").length;
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="font-medium">{goal.text}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {kpi && <>Target: {kpi.label} at {kpi.format(Number(goal.target_value))}. </>}
              {finished} of {tasks.length} tasks finished
            </p>
          </div>
          <Badge variant={goal.status === "active" ? "default" : "secondary"} className="capitalize">
            {goal.status}
          </Badge>
        </div>

        {review && (
          <div
            className={
              "flex flex-col gap-1 rounded-lg px-3 py-2.5 text-sm " + (review.outcome === "ask_founder" ? "bg-attention-soft" : "bg-muted/50")
            }
          >
            <p className={"font-semibold " + (review.outcome === "ask_founder" ? "text-attention" : review.outcome ? "" : "text-destructive")}>
              {review.outcome ? OUTCOME[review.outcome] : "The CEO could not review this"}
              <span className="ml-2 text-xs font-normal text-muted-foreground tabular-nums">{when(review.created_at)}</span>
            </p>
            <p>{review.summary ?? review.reason}</p>
            {review.question && <p className="font-medium">{review.question}</p>}
          </div>
        )}

        {tasks.length > 0 && (
          <details open={goal.status === "active" && finished < tasks.length}>
            <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Tasks by department</summary>
            <div className="mt-3 flex flex-col gap-4">
              {agents.map((a) => (
                <div key={a} className="flex flex-col gap-1.5 text-sm">
                  <AgentChip agent={a} />
                  <ul className="flex flex-col divide-y">
                    {tasks
                      .filter((t) => t.agent === a)
                      .slice(0, 6)
                      .map((t) => {
                        const st = STATUS[t.status] ?? STATUS.queued;
                        return (
                          <li key={t.id} className="flex items-start justify-between gap-3 py-2">
                            <span className="flex min-w-0 flex-col gap-0.5">
                              <span className="line-clamp-2">{t.description}</span>
                              <span className="line-clamp-2 text-xs text-muted-foreground">{taskResultText(t.result)}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              {t.status === "queued" && t.agent !== "human" && <RunTaskButton taskId={t.id} />}
                              {t.status === "needs_approval" ? (
                                <Link href="/" className={`rounded-full px-2 py-0.5 text-xs font-medium underline-offset-4 hover:underline ${st.className}`}>
                                  {st.label}
                                </Link>
                              ) : (
                                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.className}`}>{st.label}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))}
            </div>
          </details>
        )}

        {!bucket && goal.status === "active" && tasks.length > 0 && (
          <CeoAnswerForm goalId={goal.id} asked={review?.outcome === "ask_founder"} />
        )}
      </CardContent>
    </Card>
  );
}

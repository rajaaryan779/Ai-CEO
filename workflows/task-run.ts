import { getSupabase } from "@/lib/supabase/server";
import { runChosenTool, runDeptTask, resolveApproval } from "@/lib/agents/department";
import { planForObjective } from "@/lib/agents/ceo";
import { reviewObjective } from "@/lib/agents/ceo-review";
import { sortTasksByPriority } from "@/lib/agents/priority";
import { replanAllowed } from "@/lib/agents/handoff";
import { enqueue } from "@/lib/jobs/queue";

// Task execution. Runs inside lib/jobs/run.ts: after the response locally, in a
// background function on Netlify. A held action is expired by lib/jobs/sweep.ts.
async function runTaskStep(taskId: string) {
  try {
    const run = await runDeptTask(taskId);
    return { status: run.status, handoffTaskId: "handoffTaskId" in run ? run.handoffTaskId : null };
  } catch {
    // already logged as an agent_error event inside runDeptTask
    return null;
  }
}

async function approveTaskStep(taskId: string) {
  try {
    const run = await resolveApproval(taskId, true);
    return "handoffTaskId" in run ? run.handoffTaskId : null;
  } catch {
    // already logged as an event inside resolveApproval
    return null;
  }
}

// Flow D (STEVE_PLAN.md 2.3): if this task's outcome landed far from its
// predicted effect, treat the plan as stale and start a fresh planning cycle
// for the same objective — the same score<=0.35 cutoff evaluateTask already
// uses to mark a tool's predictions as unreliable.
// At most MAX_REPLANS replans per objective; past that a replan_skipped event
// says why. Returns the new plan's tasks for the caller to run.
async function checkAndReplan(taskId: string): Promise<{ objectiveId: string; taskIds: string[] } | null> {
  const supabase = getSupabase();

  const { data: task } = await supabase
    .from("tasks")
    .select("*, objectives!inner(business_id)")
    .eq("id", taskId)
    .single();
  if (!task) return null;
  const businessId = (task.objectives as { business_id: string }).business_id;

  const { data: outcome } = await supabase
    .from("outcomes")
    .select("score, expected_effect")
    .eq("task_id", taskId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (typeof outcome?.score !== "number" || outcome.score > 0.35) return null;
  // A failed tool run is a lesson, not evidence the plan's prediction was wrong.
  if ((outcome.expected_effect as { kind?: string } | null)?.kind === "tool_run") return null;

  const { count: priorReplans } = await supabase
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("type", "replan_triggered")
    .eq("payload->>objective_id", task.objective_id);
  if (!replanAllowed(priorReplans ?? 0)) {
    await supabase.from("events").insert({
      business_id: businessId,
      agent: "ceo",
      type: "replan_skipped",
      payload: { objective_id: task.objective_id, reason: `replan limit reached (${priorReplans} replans already)`, score: outcome.score },
    });
    return null;
  }

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "ceo",
    type: "replan_triggered",
    payload: { objective_id: task.objective_id, reason: "task outcome missed predicted effect", score: outcome.score },
  });

  try {
    const tasks = await planForObjective(task.objective_id);
    return tasks.length ? { objectiveId: task.objective_id as string, taskIds: tasks.map((t) => t.id as string) } : null;
  } catch {
    // paused business / daily cap / objective already met — skip silently,
    // same as a human choosing not to replan right now
    return null;
  }
}

async function prioritizeTaskIdsStep(taskIds: string[]) {
  if (taskIds.length <= 1) return taskIds;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, priority, created_at")
    .in("id", taskIds);
  if (error || !data?.length) return taskIds;
  return sortTasksByPriority(data).map((t) => t.id);
}

type TaskRun = { status: string; handoffTaskId?: string | null } | null;

// Runs a task (unless `first` already did), then the teammates it hands off to, in
// line so model calls stay one at a time; MAX_HANDOFF_HOPS ends the chain.
// Returns the replanned task ids for the caller to queue.
async function runChain(taskId: string, first?: TaskRun): Promise<string[]> {
  const replanned: string[] = [];
  let id: string | null = taskId;
  let run: TaskRun | undefined = first;
  while (id) {
    if (run === undefined) run = await runTaskStep(id);
    const replan = await checkAndReplan(id);
    if (replan) replanned.push(...replan.taskIds);
    id = run?.handoffTaskId ?? null;
    run = undefined;
  }
  return replanned;
}

// One model call at a time, highest priority first. Replanned tasks join the end of
// the same queue. When it is empty the CEO reviews the results and may add the next
// round (at most MAX_CEO_ROUNDS, lib/agents/ceo-loop.ts), which runs as its own job
// so that one job stays inside the background function's time limit.
export async function runObjectiveWorkflow(objectiveId: string, taskIds: string[]) {
  const queue = await prioritizeTaskIdsStep(taskIds);
  for (let i = 0; i < queue.length; i++) queue.push(...(await runChain(queue[i])));
  await startRound(objectiveId, await ceoReviewStep(objectiveId));
}

async function startRound(objectiveId: string, taskIds: string[]) {
  if (taskIds.length) await enqueue({ kind: "objective", objectiveId, taskIds });
}

export async function runSingleTaskWorkflow(taskId: string) {
  await startReplanned(taskId, await runChain(taskId));
}

async function runChosenToolStep(taskId: string, action: { tool: string; params: Record<string, unknown> }) {
  return (await runChosenTool(taskId, action)).status;
}

// One tool run by hand from a bot's page (app/api/marketing/bots/[botId]/run).
export async function runChosenToolWorkflow(taskId: string, action: { tool: string; params: Record<string, unknown> }) {
  await runChosenToolStep(taskId, action);
}

export async function approveTaskWorkflow(taskId: string) {
  await startReplanned(taskId, await runChain(taskId, { status: "done", handoffTaskId: await approveTaskStep(taskId) ?? null }));
}

async function objectiveOfStep(taskId: string) {
  const { data } = await getSupabase().from("tasks").select("objective_id").eq("id", taskId).maybeSingle();
  return (data?.objective_id as string | undefined) ?? null;
}

async function startReplanned(taskId: string, ids: string[]) {
  if (!ids.length) return closeLoop(taskId);
  const objectiveId = await objectiveOfStep(taskId);
  if (objectiveId) await startRound(objectiveId, ids);
}

// The CEO reads the finished goal's results; returns the next round's task ids.
// Does nothing while other tasks of the goal are still open.
async function ceoReviewStep(objectiveId: string, byFounder = false, note = "") {
  return reviewObjective(objectiveId, byFounder, note);
}

async function closeLoop(taskId: string) {
  const objectiveId = await objectiveOfStep(taskId);
  if (!objectiveId) return;
  await startRound(objectiveId, await ceoReviewStep(objectiveId));
}

// After a task ended outside a run: a person marked it done, the founder rejected it, or its approval expired.
export async function taskEndedWorkflow(taskId: string) {
  await closeLoop(taskId);
}

// The founder answered the CEO, or pressed "Review now", on the CEO's page.
export async function ceoReviewWorkflow(objectiveId: string, note = "") {
  await startRound(objectiveId, await ceoReviewStep(objectiveId, true, note));
}

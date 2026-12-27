import { getSupabase } from "@/lib/supabase/server";
import { runDeptTask, resolveApproval } from "@/lib/agents/department";
import { planForObjective } from "@/lib/agents/ceo";
import { sortTasksByPriority } from "@/lib/agents/priority";

// Task execution. Runs inside lib/jobs/run.ts: after the response locally, in a
// background function on Netlify. A held action is expired by lib/jobs/sweep.ts.
async function runTaskStep(taskId: string) {
  try {
    return (await runDeptTask(taskId)).status;
  } catch {
    // already logged as an agent_error event inside runDeptTask
    return null;
  }
}

async function approveTaskStep(taskId: string) {
  try {
    await resolveApproval(taskId, true);
  } catch {
    // already logged as an event inside resolveApproval
  }
}

// Flow D (STEVE_PLAN.md 2.3): if this task's outcome landed far from its
// predicted effect, treat the plan as stale and start a fresh planning cycle
// for the same objective — the same score<=0.35 cutoff evaluateTask already
// uses to mark a tool's predictions as unreliable.
// ponytail: no loop-guard on repeated replanning — the existing daily cost
// cap (lib/policy/budget.ts) already stops a runaway replan chain.
async function checkAndReplan(taskId: string) {
  const supabase = getSupabase();

  const { data: task } = await supabase
    .from("tasks")
    .select("*, objectives!inner(business_id)")
    .eq("id", taskId)
    .single();
  if (!task) return;
  const businessId = (task.objectives as { business_id: string }).business_id;

  const { data: outcome } = await supabase
    .from("outcomes")
    .select("score")
    .eq("task_id", taskId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (typeof outcome?.score !== "number" || outcome.score > 0.35) return;

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "ceo",
    type: "replan_triggered",
    payload: { objective_id: task.objective_id, reason: "task outcome missed predicted effect", score: outcome.score },
  });

  try {
    await planForObjective(task.objective_id);
  } catch {
    // paused business / daily cap / objective already met — skip silently,
    // same as a human choosing not to replan right now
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

// One model call at a time, highest priority first.
export async function runObjectiveWorkflow(objectiveId: string, taskIds: string[]) {
  const orderedIds = await prioritizeTaskIdsStep(taskIds);
  for (const taskId of orderedIds) {
    await runTaskStep(taskId);
    await checkAndReplan(taskId);
  }
}

export async function runSingleTaskWorkflow(taskId: string) {
  await runTaskStep(taskId);
  await checkAndReplan(taskId);
}

export async function approveTaskWorkflow(taskId: string) {
  await approveTaskStep(taskId);
  await checkAndReplan(taskId);
}

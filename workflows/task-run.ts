import { sleep } from "workflow";
import { start } from "workflow/api";
import { getSupabase } from "@/lib/supabase/server";
import { runDeptTask, resolveApproval } from "@/lib/agents/department";
import { planForObjective } from "@/lib/agents/ceo";
import { sortTasksByPriority } from "@/lib/agents/priority";
import { approvalDeadline, expireApproval } from "@/lib/policy/approvals";

// STEVE_PLAN.md 3 names Vercel Workflow for task execution: "long-running,
// crash-safe, can pause for approval". Wrapping each run in a step gives it
// that for free (persisted result, automatic retry) without touching the
// agent logic itself.
async function runTaskStep(taskId: string) {
  "use step";
  try {
    return (await runDeptTask(taskId)).status;
  } catch {
    // already logged as an agent_error event inside runDeptTask
    return null;
  }
}

async function approvalDeadlineStep(taskId: string) {
  "use step";
  return approvalDeadline(taskId);
}

async function expireApprovalStep(taskId: string) {
  "use step";
  await expireApproval(taskId);
}

// A held action waits for the founder at most the business's approval time limit.
// The sleep is durable: it survives restarts and costs nothing while waiting.
export async function approvalTimerWorkflow(taskId: string) {
  "use workflow";
  await sleep(await approvalDeadlineStep(taskId));
  await expireApprovalStep(taskId);
}

async function approveTaskStep(taskId: string) {
  "use step";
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
  "use step";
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
  "use step";
  if (taskIds.length <= 1) return taskIds;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, priority, created_at")
    .in("id", taskIds);
  if (error || !data?.length) return taskIds;
  return sortTasksByPriority(data).map((t) => t.id);
}

// Replaces the sequential after() loop that used to run objective's tasks —
// same order, same "one real claude -p call at a time", now durable + priority-ordered.
export async function runObjectiveWorkflow(objectiveId: string, taskIds: string[]) {
  "use workflow";
  const orderedIds = await prioritizeTaskIdsStep(taskIds);
  for (const taskId of orderedIds) {
    if ((await runTaskStep(taskId)) === "needs_approval") await start(approvalTimerWorkflow, [taskId]);
    await checkAndReplan(taskId);
  }
}

export async function runSingleTaskWorkflow(taskId: string) {
  "use workflow";
  if ((await runTaskStep(taskId)) === "needs_approval") await start(approvalTimerWorkflow, [taskId]);
  await checkAndReplan(taskId);
}

export async function approveTaskWorkflow(taskId: string) {
  "use workflow";
  await approveTaskStep(taskId);
  await checkAndReplan(taskId);
}

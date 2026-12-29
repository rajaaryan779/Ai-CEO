import { getSupabase } from "@/lib/supabase/server";
import { evaluateTask } from "@/lib/agents/evaluator";
import { notify } from "@/lib/notify";
import { reportToCeo } from "@/lib/agents/ceo-reports";
import type { TeamMember } from "@/lib/team";

// After a task for a person is created (by the CEO or the founder): log it and tell them.
export async function announceHumanTask(
  businessId: string,
  task: { id: string; description: string },
  assignee: TeamMember | null,
  assignedBy: string,
) {
  await getSupabase().from("events").insert({
    business_id: businessId,
    task_id: task.id,
    agent: assignedBy,
    type: "task_assigned",
    payload: { to: assignee?.name ?? "unassigned", description: task.description },
  });
  await notify({
    type: "task_assigned",
    title: `New task${assignee ? ` for ${assignee.name}` : " (no one assigned yet)"}`,
    detail: `${task.description}\nMark it done on the Team page.`,
    to: assignee?.name,
  });
}

// A person reports back. Done tasks with a predicted effect are scored like agent tasks.
export async function completeHumanTask(taskId: string, outcome: "done" | "blocked", note: string) {
  const supabase = getSupabase();
  const { data: task } = await supabase
    .from("tasks")
    .select("id, agent, status, description, predicted_effect, assignee_id, objectives!inner(business_id), team_members(name)")
    .eq("id", taskId)
    .maybeSingle();
  if (!task) return { status: 404, body: { error: "task not found" } };
  if (task.agent !== "human") return { status: 400, body: { error: "only tasks for people can be marked here" } };
  if (task.status !== "queued") return { status: 409, body: { error: `task is already ${task.status}` } };

  const businessId = (task.objectives as unknown as { business_id: string }).business_id;
  const by = (task.team_members as unknown as { name: string } | null)?.name ?? "the founder";
  const result =
    outcome === "done"
      ? { status: "ok", summary: note || "Marked done", by }
      : { ok: false, reason: note || "Could not be done", by };

  const { data: updated } = await supabase
    .from("tasks")
    .update({ status: outcome === "done" ? "done" : "failed", result })
    .eq("id", taskId)
    .eq("status", "queued")
    .select("id");
  if (!updated?.length) return { status: 409, body: { error: "task changed while saving; reload and try again" } };

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: "human",
    type: outcome === "done" ? "human_task_done" : "human_task_blocked",
    payload: { by, note },
  });
  await reportToCeo(businessId, { id: taskId, agent: "human" }, { ok: outcome === "done", summary: `${by}: ${note || (outcome === "done" ? "done" : "could not be done")}` });
  if (outcome === "done") await evaluateTask(businessId, taskId, "human", "manual", task.predicted_effect);
  return { status: 200, body: { status: outcome } };
}

import { getSupabase } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { reportToCeo } from "@/lib/agents/ceo-reports";
import { supervisorOf, teamFor } from "@/lib/team";

const HOUR = 36e5;

async function ttlFor(businessId: string) {
  const { data } = await getSupabase().from("businesses").select("approval_ttl_hours").eq("id", businessId).single();
  return Number(data?.approval_ttl_hours ?? 48);
}

// Cancels a held action the founder never answered. Safe to call twice or after an
// answer: it only touches a task that is still waiting.
export async function expireApproval(taskId: string) {
  const supabase = getSupabase();
  const { data: task } = await supabase
    .from("tasks")
    .select("id, agent, status, objectives!inner(business_id)")
    .eq("id", taskId)
    .maybeSingle();
  if (!task || task.status !== "needs_approval") return false;

  const businessId = (task.objectives as unknown as { business_id: string }).business_id;
  const ttl = await ttlFor(businessId);
  const result = { ok: false, reason: `approval expired: no answer within ${ttl} hours` };
  const { data: updated } = await supabase
    .from("tasks")
    .update({ status: "failed", result })
    .eq("id", taskId)
    .eq("status", "needs_approval")
    .select("id");
  if (!updated?.length) return false;

  // A held post goes back to draft, so it can be edited or sent again.
  const { data: chosen } = await supabase
    .from("events").select("payload").eq("task_id", taskId).eq("type", "tool_chosen")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const contentId = (chosen?.payload as { params?: { content_id?: unknown } } | undefined)?.params?.content_id;
  if (typeof contentId === "string") {
    await supabase.from("content_items").update({ status: "draft" }).eq("id", contentId).eq("business_id", businessId).eq("status", "in_review");
  }

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent: task.agent,
    type: "approval_expired",
    payload: result,
  });
  await reportToCeo(businessId, { id: task.id as string, agent: task.agent as string }, { ok: false, summary: result.reason });
  await notify({
    type: "approval_expired",
    title: `Approval expired: a ${task.agent} action was cancelled`,
    detail: result.reason,
    to: supervisorOf(await teamFor(businessId), task.agent)?.name,
  });
  return true;
}

// When the timer for a freshly held task should fire.
export async function approvalDeadline(taskId: string) {
  const { data: task } = await getSupabase()
    .from("tasks")
    .select("objectives!inner(business_id)")
    .eq("id", taskId)
    .single();
  const businessId = (task?.objectives as unknown as { business_id: string } | undefined)?.business_id;
  const ttl = businessId ? await ttlFor(businessId) : 48;
  return new Date(Date.now() + ttl * HOUR);
}

// Catch-up for tasks held before the timer existed, or whose timer was lost.
// Age counts from the policy decision that held the task.
export async function expireOverdueApprovals(businessId: string, onExpired?: (taskId: string) => Promise<void>) {
  const supabase = getSupabase();
  const ttl = await ttlFor(businessId);
  const { data: pending } = await supabase
    .from("tasks")
    .select("id, created_at, objectives!inner(business_id)")
    .eq("objectives.business_id", businessId)
    .eq("status", "needs_approval");
  if (!pending?.length) return 0;

  const { data: holds } = await supabase
    .from("events")
    .select("task_id, created_at")
    .in(
      "task_id",
      pending.map((t) => t.id),
    )
    .eq("type", "policy_decision")
    .order("created_at", { ascending: false });

  let expired = 0;
  for (const t of pending) {
    const heldAt = holds?.find((h) => h.task_id === t.id)?.created_at ?? t.created_at;
    if (Date.now() - Date.parse(heldAt) > ttl * HOUR && (await expireApproval(t.id))) {
      expired++;
      await onExpired?.(t.id);
    }
  }
  return expired;
}

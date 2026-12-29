import { getSupabase } from "@/lib/supabase/server";

// Every department tells the CEO how a task ended, good or bad. The CEO's next plan and
// review read these (lib/agents/ceo.ts, lib/agents/ceo-review.ts) and its page lists them.
export async function reportToCeo(
  businessId: string,
  task: { id: string; agent: string },
  report: { ok: boolean; summary: string; tool?: string; bot_id?: string | null; data?: unknown },
) {
  await getSupabase().from("events").insert({
    business_id: businessId,
    task_id: task.id,
    agent: task.agent,
    type: "department_report_to_ceo",
    payload: { from_department: task.agent, ...report },
  });
}

import { getSupabase } from "@/lib/supabase/server";
import { MONITOR_STATE_EVENT } from "@/lib/intelligence/monitoring";
import { monitorDue } from "@/lib/jobs/due";
import { enqueue } from "@/lib/jobs/queue";

// The Intelligence Bot's daily monitoring. It used to sleep in a durable loop;
// now lib/jobs/sweep.ts starts each day's run.
const STARTED_EVENT = "intelligence_scheduled";

async function latest(businessId: string, type: string) {
  const { data } = await getSupabase()
    .from("events")
    .select("payload, created_at")
    .eq("business_id", businessId)
    .eq("type", type)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

// Recorded before the run starts, so the next sweep does not start a second one.
export async function claimScheduledRun(businessId: string): Promise<void> {
  const { error } = await getSupabase()
    .from("events")
    .insert({ business_id: businessId, agent: "marketing", type: STARTED_EVENT, payload: {} });
  if (error) throw new Error(`could not record the monitoring run: ${error.message}`);
}

export async function startDueMonitoring(businessId: string): Promise<boolean> {
  const state = await latest(businessId, MONITOR_STATE_EVENT);
  const enabled = (state?.payload as { enabled?: boolean } | undefined)?.enabled === true;
  if (!enabled) return false;
  const started = await latest(businessId, STARTED_EVENT);
  if (!monitorDue(enabled, (started?.created_at as string | undefined) ?? null)) return false;
  await claimScheduledRun(businessId);
  await enqueue({ kind: "monitor", businessId, trigger: "scheduled" });
  return true;
}

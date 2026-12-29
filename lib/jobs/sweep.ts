import { getSupabase } from "@/lib/supabase/server";
import { expireOverdueApprovals } from "@/lib/policy/approvals";
import { campaignMidpoint, campaignReadout } from "@/lib/campaigns/flow";
import { campaignStep } from "@/lib/jobs/due";
import { taskEndedWorkflow } from "@/workflows/task-run";
import { runMonitoringIfDue } from "@/workflows/intelligence";

// Replaces the durable sleeps: a scheduled run expires unanswered approvals and
// does each campaign's halfway check and end readout, and the daily monitoring.
export async function sweep(): Promise<{ expired: number; midpoints: number; readouts: number; monitored: number }> {
  const supabase = getSupabase();
  const done = { expired: 0, midpoints: 0, readouts: 0, monitored: 0 };

  const { data: businesses } = await supabase.from("businesses").select("id");
  for (const b of businesses ?? []) {
    const expired = await expireOverdueApprovals(b.id);
    done.expired += expired.length;
    // The goal may be finished now, so the CEO gets to review it.
    for (const taskId of expired) await taskEndedWorkflow(taskId);
    if (await runMonitoringIfDue(b.id)) done.monitored++;
  }

  const { data: campaigns } = await supabase.from("campaigns").select("id, status, approved_at, end_date").eq("status", "approved");
  for (const c of campaigns ?? []) {
    const { count } = await supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .in("type", ["campaign_midpoint", "campaign_off_track"])
      .eq("payload->>campaign_id", c.id);
    const step = campaignStep(c, (count ?? 0) > 0);
    if (step === "midpoint") {
      await campaignMidpoint(c.id);
      done.midpoints++;
    } else if (step === "readout" && (await campaignReadout(c.id))) {
      done.readouts++;
    }
  }
  return done;
}

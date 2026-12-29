import { getSupabase } from "@/lib/supabase/server";
import { expireOverdueApprovals } from "@/lib/policy/approvals";
import { campaignMidpoint, campaignReadout } from "@/lib/campaigns/flow";
import { campaignStep } from "@/lib/jobs/due";
import { startDueMonitoring } from "@/lib/jobs/monitor";
import { taskEndedWorkflow } from "@/workflows/task-run";

// Replaces the durable sleeps: a scheduled run expires unanswered approvals (and
// lets the CEO review the goal), does each campaign's halfway check and end
// readout, and starts the day's monitoring.
export async function sweep(): Promise<{ expired: number; midpoints: number; readouts: number; monitors: number }> {
  const supabase = getSupabase();
  const done = { expired: 0, midpoints: 0, readouts: 0, monitors: 0 };

  const { data: businesses } = await supabase.from("businesses").select("id");
  for (const b of businesses ?? []) {
    done.expired += await expireOverdueApprovals(b.id, taskEndedWorkflow);
    if (await startDueMonitoring(b.id)) done.monitors++;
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

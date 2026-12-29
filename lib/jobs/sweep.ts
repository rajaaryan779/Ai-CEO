import { getSupabase } from "@/lib/supabase/server";
import { expireOverdueApprovals } from "@/lib/policy/approvals";
import { campaignMidpoint, campaignReadout } from "@/lib/campaigns/flow";
import { campaignStep } from "@/lib/jobs/due";
import { startDueMonitoring } from "@/lib/jobs/monitor";
import { queueDuePosts } from "@/lib/marketing/due";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { taskEndedWorkflow } from "@/workflows/task-run";

// Replaces the durable sleeps: a scheduled run expires unanswered approvals (and
// lets the CEO review the goal), does each campaign's halfway check and end
// readout, starts the day's monitoring and asks the founder about posts that are due.
export async function sweep(): Promise<{ expired: number; midpoints: number; readouts: number; monitors: number; queued: number }> {
  const supabase = getSupabase();
  const done = { expired: 0, midpoints: 0, readouts: 0, monitors: 0, queued: 0 };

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

  // Only the business the dashboard shows, so no approval waits where no one looks.
  const business = await getPrimaryBusiness();
  if (business && business.status !== "paused") {
    try {
      done.queued = (await queueDuePosts(business.id, { auto: true })).waiting.length;
    } catch (err) {
      console.error("queueing due posts failed:", (err as Error).message);
    }
  }
  return done;
}

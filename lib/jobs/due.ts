// Which timers have come due. Pure, so plain node can test it.
export type CampaignClock = { status: string; approved_at: string | null; end_date: string };

export function campaignStep(c: CampaignClock, midpointDone: boolean, now = Date.now()): "midpoint" | "readout" | null {
  if (c.status !== "approved" || !c.approved_at) return null;
  const start = Date.parse(c.approved_at);
  const end = Date.parse(c.end_date);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (now >= end) return "readout";
  return !midpointDone && now >= start + (end - start) / 2 ? "midpoint" : null;
}

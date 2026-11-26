// Pure campaign helpers, shared by the readout, the mid-point check, the CEO and the page.

type Brief = {
  name: string;
  goal: string;
  audience: string;
  segment?: string | null;
  pillar?: string | null;
  message: string;
  channels: string[];
  offer?: string | null;
  budget_usd: number | string;
  tier: number;
  end_date: string;
};

// What the CEO reads so every task carries the campaign's message and channels.
export function campaignBrief(c: Brief): string {
  return [
    `Campaign brief "${c.name}" (tier ${c.tier}, ends ${c.end_date}):`,
    `- Goal: ${c.goal}`,
    `- Audience: ${c.audience}${c.segment ? ` (segment: ${c.segment})` : ""}`,
    `- One message: ${c.message}${c.pillar ? ` (pillar: ${c.pillar})` : ""}`,
    `- Channels: ${c.channels.length ? c.channels.join(", ") : "any"}`,
    `- Offer: ${c.offer || "none"}`,
    `- Budget: $${Number(c.budget_usd)} in total; no task may spend beyond it.`,
    "Every task must serve this message on these channels.",
  ].join("\n");
}

// A campaign counts as a hit when it closes at least this share of the gap to its target.
export const HIT_PCT = 70;

// How far the metric moved from baseline toward target, in percent of the gap.
// Works for "lower is better" metrics (churn) too, since the gap is negative there.
export function progressPct(baseline: number | null, current: number | null, target: number): number | null {
  if (baseline === null || current === null) return null;
  const gap = target - baseline;
  if (gap === 0) return current === target ? 100 : 0;
  return Math.round(((current - baseline) / gap) * 100);
}

// True when the metric is on the wrong side of the no-result floor.
export function belowFloor(current: number, floor: number, baseline: number | null, target: number): boolean {
  const lowerIsBetter = baseline !== null && target < baseline;
  return lowerIsBetter ? current > floor : current < floor;
}

// The halfway moment between approval and the end date.
export function midpoint(approvedAt: Date, endDate: Date): Date {
  return new Date(approvedAt.getTime() + (endDate.getTime() - approvedAt.getTime()) / 2);
}

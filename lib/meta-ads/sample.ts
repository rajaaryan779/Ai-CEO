// Made-up results for building and testing before a Meta account exists. They cover every case the
// report handles: a tired ad, a new ad, a paused ad, a missing value and a campaign with no last week.
import { weekWindows, type ReportInput, type Row } from "./metrics.ts";

const row = (
  id: string,
  name: string,
  spend: number,
  impressions: number,
  frequency: number | null,
  linkClicks: number,
  leads: number | null,
): Row => ({ id, name, spend, impressions, frequency, linkClicks, leads });

export function sampleReportInput(now: Date): ReportInput {
  const timezone = "UTC";
  const { current, previous } = weekWindows(now, timezone);
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  return {
    accountName: "Sample ad account",
    currency: "USD",
    timezone,
    current: {
      ...current,
      account: row("account", "Account", 420, 28600, 2.1, 310, 14),
      campaigns: [
        row("c1", "Demo offer", 210, 14000, 3.1, 140, 6),
        row("c2", "Price guide", 150, 12000, 1.6, 132, 8),
        row("c3", "New video", 60, 2600, 1.1, 38, null),
      ],
      ads: [
        row("a1", "Demo offer: photo", 200, 13500, 3.1, 132, 6),
        row("a2", "Demo offer: old banner", 10, 500, 1.2, 8, null),
        row("a3", "Price guide: photo", 100, 8000, 1.6, 90, 5),
        row("a4", "Price guide: carousel", 50, 4000, null, 42, 3),
        row("a5", "New video: short clip", 60, 2600, 1.1, 38, null),
      ],
    },
    previous: {
      ...previous,
      account: row("account", "Account", 340, 29500, 1.9, 392, 18),
      campaigns: [row("c1", "Demo offer", 180, 17000, 2.4, 255, 10), row("c2", "Price guide", 160, 12500, 1.5, 137, 8)],
      ads: [
        row("a1", "Demo offer: photo", 150, 14000, 2.4, 210, 8),
        row("a2", "Demo offer: old banner", 30, 3000, 1.8, 45, 2),
        row("a3", "Price guide: photo", 100, 8000, 1.5, 90, 5),
        row("a4", "Price guide: carousel", 60, 4500, 1.4, 47, 3),
      ],
    },
    ads: [
      { id: "a1", status: "ACTIVE", createdAt: hoursAgo(900) },
      { id: "a2", status: "PAUSED", createdAt: hoursAgo(900) },
      { id: "a3", status: "ACTIVE", createdAt: hoursAgo(900) },
      { id: "a4", status: "ACTIVE", createdAt: hoursAgo(900) },
      { id: "a5", status: "ACTIVE", createdAt: hoursAgo(40) },
    ],
  };
}

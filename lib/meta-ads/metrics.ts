// Week-against-week comparison of Meta ad results. No imports, so plain Node checks can run it.
// The comparison rules (equal periods, missing stays missing, caution with small numbers) are
// adapted from langchain-ai/paid-media-agent (Apache-2.0); this TypeScript is written fresh.

// null means Meta did not report the value. It is never treated as 0.
export type Row = {
  id: string;
  name: string;
  spend: number | null;
  impressions: number | null;
  frequency: number | null;
  linkClicks: number | null;
  leads: number | null;
};
export type AdInfo = { id: string; status: string; createdAt: string };
export type Week = { since: string; until: string; account: Row | null; campaigns: Row[]; ads: Row[] };
export type ReportInput = {
  accountName: string;
  currency: string;
  timezone: string;
  current: Week;
  previous: Week;
  ads: AdInfo[];
};
export type Metric = "spend" | "impressions" | "frequency" | "linkClicks" | "leads" | "ctr" | "cpm" | "costPerLead";
// change is a fraction: 0.05 is +5%.
export type Change = { current: number | null; previous: number | null; change: number | null };
export type Comparison = { id: string; name: string; metrics: Record<Metric, Change>; smallNumbers: boolean };
export type Verdict = "tired" | "ok" | "too_new" | "inactive" | "unknown";
export type Analysis = {
  account: Comparison | null;
  campaigns: Comparison[];
  ads: { id: string; name: string; verdict: Verdict }[];
};

const SMALL_LEAD_COUNT = 10;
const MIN_AGE_HOURS = 72;
const MIN_IMPRESSIONS = 1000;
// docs/marketing-growth/05-paid-acquisition-meta-ads.md section 3.4
const TIRED = { frequencyAbove: 2.5, ctrChange: -0.25, cpmChange: 0.3 };

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

// The last 7 full days in the account's time zone, and the 7 before them.
export function weekWindows(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const today = Date.UTC(part("year"), part("month") - 1, part("day"));
  return {
    current: { since: isoDay(today - 7 * DAY_MS), until: isoDay(today - DAY_MS) },
    previous: { since: isoDay(today - 14 * DAY_MS), until: isoDay(today - 8 * DAY_MS) },
  };
}

function ratio(top: number | null | undefined, bottom: number | null | undefined, scale = 1): number | null {
  return top == null || !bottom ? null : round6((top / bottom) * scale);
}

function metricsOf(row: Row | null): Record<Metric, number | null> {
  return {
    spend: row?.spend ?? null,
    impressions: row?.impressions ?? null,
    frequency: row?.frequency ?? null,
    linkClicks: row?.linkClicks ?? null,
    leads: row?.leads ?? null,
    ctr: ratio(row?.linkClicks, row?.impressions),
    cpm: ratio(row?.spend, row?.impressions, 1000),
    costPerLead: ratio(row?.spend, row?.leads),
  };
}

export function compareRows(current: Row | null, previous: Row | null): Comparison {
  const cur = metricsOf(current);
  const prev = metricsOf(previous);
  const metrics = Object.fromEntries(
    (Object.keys(cur) as Metric[]).map((m) => {
      const [c, p] = [cur[m], prev[m]];
      return [m, { current: c, previous: p, change: c === null || !p ? null : round6((c - p) / p) }];
    }),
  ) as Record<Metric, Change>;
  const known = [cur.leads, prev.leads].filter((n) => n !== null);
  const named = current ?? previous;
  return { id: named?.id ?? "", name: named?.name ?? "", metrics, smallNumbers: known.some((n) => n < SMALL_LEAD_COUNT) };
}

export function judgeAd(c: Comparison, info: AdInfo | undefined, now: Date): Verdict {
  if (!info) return "unknown";
  if (info.status !== "ACTIVE") return "inactive";
  const impressions = c.metrics.impressions.current;
  const ageHours = (now.getTime() - Date.parse(info.createdAt)) / 3_600_000;
  if (impressions === null || Number.isNaN(ageHours)) return "unknown";
  if (ageHours < MIN_AGE_HOURS || impressions < MIN_IMPRESSIONS) return "too_new";
  const frequency = c.metrics.frequency.current;
  const ctr = c.metrics.ctr.change;
  const cpm = c.metrics.cpm.change;
  if (frequency === null || ctr === null || cpm === null) return "unknown";
  return frequency > TIRED.frequencyAbove && ctr <= TIRED.ctrChange && cpm >= TIRED.cpmChange ? "tired" : "ok";
}

function compareAll(current: Row[], previous: Row[]): Comparison[] {
  const cur = new Map(current.map((r) => [r.id, r]));
  const prev = new Map(previous.map((r) => [r.id, r]));
  return [...new Set([...cur.keys(), ...prev.keys()])]
    .map((id) => compareRows(cur.get(id) ?? null, prev.get(id) ?? null))
    .sort((a, b) => (b.metrics.spend.current ?? -1) - (a.metrics.spend.current ?? -1));
}

export function analyze(input: ReportInput, now: Date): Analysis {
  const { current, previous } = input;
  const info = new Map(input.ads.map((a) => [a.id, a]));
  return {
    account: current.account || previous.account ? compareRows(current.account, previous.account) : null,
    campaigns: compareAll(current.campaigns, previous.campaigns),
    ads: compareAll(current.ads, previous.ads).map((c) => ({ id: c.id, name: c.name, verdict: judgeAd(c, info.get(c.id), now) })),
  };
}

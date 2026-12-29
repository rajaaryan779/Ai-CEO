// Pure logic for the Intelligence Bot's scheduled monitoring run
// (workflows/intelligence.ts): what to check, how to summarise it, and whether
// the daily run is due. No I/O here; see monitoring.check.mjs.

export const MONITOR_STATE_EVENT = "intelligence_monitor";
export const MONITOR_INTERVAL = "24h";
export const PRICING_CAP = 5;

export type MonitorTool = "monitor_competitors" | "detect_site_changes" | "track_competitor_pricing" | "monitor_news_and_mentions" | "monitor_seo_changes";
export type MonitorCall = { tool: MonitorTool; params: Record<string, unknown> };
// problems: data the check could not get (unreachable sites, unread sitemap files,
// source errors); a check with problems ran but is not counted as ok.
export type MonitorOutcome = { tool: MonitorTool; subject: string; ok: boolean; summary: string; problems?: number };
// Latest intelligence_monitor event payload.
export type MonitorState = { enabled?: boolean } | null | undefined;

const PLACEHOLDER_NAMES = new Set([
  "", "business", "my business", "your business", "new business", "company", "my company", "your company",
  "test", "demo", "example", "sample", "untitled", "acme", "acme inc",
]);

export function isPlaceholderName(name: string | null | undefined): boolean {
  const n = (name ?? "").trim().toLowerCase().replace(/[.\s]+/g, " ").trim();
  return n.length < 2 || PLACEHOLDER_NAMES.has(n);
}

const bareDomain = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

// Model-free checks only. `report: false` stops the signal tools from saving a
// knowledge document per run (each would schedule a model-built graph);
// their snapshots still record what changed.
export function monitoringPlan(competitorDomains: string[], businessName: string | null | undefined, website?: string | null): MonitorCall[] {
  const domains = [...new Set(competitorDomains.map(bareDomain).filter(Boolean))];
  const calls: MonitorCall[] = [];
  if (domains.length) {
    calls.push({ tool: "monitor_competitors", params: {} });
    calls.push({ tool: "detect_site_changes", params: { report: false } });
    for (const domain of domains.slice(0, PRICING_CAP)) calls.push({ tool: "track_competitor_pricing", params: { domain, report: false } });
  }
  if (!isPlaceholderName(businessName)) calls.push({ tool: "monitor_news_and_mentions", params: { query: businessName!.trim(), report: false } });
  const own = bareDomain(website ?? "");
  if (own) calls.push({ tool: "monitor_seo_changes", params: { domain: own, report: false } });
  return calls;
}

export function subjectOf(call: MonitorCall): string {
  return String(call.params.domain ?? call.params.query ?? "all tracked");
}

// Counts what a signal tool's result data says it could not get: top-level
// `errors`, and per-item `error` or `failed` (unread files) in `competitors` or `sites`.
export function dataProblems(data: unknown): number {
  const d = (data ?? {}) as Record<string, unknown>;
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  let n = len(d.errors);
  for (const key of ["competitors", "sites"]) {
    const items = d[key];
    if (!Array.isArray(items)) continue;
    for (const it of items as Array<Record<string, unknown>>) {
      if (it?.error || len(it?.failed)) n++;
    }
  }
  return n;
}

export function summarizeRun(outcomes: MonitorOutcome[]): string {
  if (!outcomes.length) return "Nothing to monitor: no tracked competitors and no real business name.";
  const status = (o: MonitorOutcome) => (!o.ok ? "FAILED " : o.problems ? `PARTIAL (${o.problems} problem(s)) ` : "");
  const ok = outcomes.filter((o) => o.ok && !o.problems).length;
  const partial = outcomes.filter((o) => o.ok && o.problems).length;
  const lines = outcomes.map((o) => `${status(o)}${o.tool} (${o.subject}): ${o.summary}`);
  return `Monitoring: ${ok}/${outcomes.length} checks ok${partial ? `, ${partial} partial` : ""}. ${lines.join(" | ")}`.slice(0, 2000);
}

// Turning monitoring on starts a run itself, so the sweep leaves the first hour alone.
export function monitorDue(state: MonitorState, stateAt: string | null, lastRunAt: string | null, now = Date.now()): boolean {
  if (state?.enabled !== true) return false;
  if (stateAt && now - Date.parse(stateAt) < 36e5) return false;
  return !lastRunAt || now - Date.parse(lastRunAt) >= 24 * 36e5;
}

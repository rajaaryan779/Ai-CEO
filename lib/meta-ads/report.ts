// Turns ad results into the weekly report. Code writes every figure; the model only adds an
// explanation, which is dropped if it contains a number that isn't in the results.
import { fetchReportInput } from "./client.ts";
import { analyze, type Analysis, type Change, type Comparison, type Metric, type ReportInput } from "./metrics.ts";
import { sampleReportInput } from "./sample.ts";
import { resolveSource } from "./source.ts";

export type Narrative = { explanation: string; suggestions: string[] };
export type Explain = (facts: string) => Promise<Narrative>;
export type Report = {
  sample: boolean;
  slug: string;
  title: string;
  markdown: string;
  summary: string;
  data: Record<string, unknown>;
};

const SAMPLE_LABEL = "SAMPLE DATA: no Meta account connected";
const NOT_REPORTED = "not reported";
const NO_ACTIVITY = "No ad activity reported in the last 14 full days.";
const LIST_LIMIT = 10;

// Campaign and ad names, and the model's text, become one plain line without markup.
function oneLine(raw: string, max: number): string {
  const flat = raw.replace(/[\p{C}\p{Z}\s]+/gu, " ").replace(/[[\]<>|`]/g, "").trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}
const nameOf = (c: { name: string }) => oneLine(c.name, 80) || "(no name)";

function percent(change: number | null): string {
  if (change === null) return NOT_REPORTED;
  const n = Math.round(change * 100);
  return n > 0 ? `+${n}%` : `${n || 0}%`;
}

type Format = (metric: Metric, value: number | null) => string;
function formatter(currency: string): Format {
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const fixed = (n: number, d: number) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return (metric, value) => {
    if (value === null) return NOT_REPORTED;
    if (metric === "spend" || metric === "cpm" || metric === "costPerLead") return fixed(value, digits);
    if (metric === "ctr") return `${fixed(value * 100, 2)}%`;
    if (metric === "frequency") return fixed(value, 1);
    return value.toLocaleString("en-US");
  };
}

function versus(metric: Metric, change: Change, format: Format): string {
  const { current, previous } = change;
  if (current === null && previous === null) return NOT_REPORTED;
  const compared = change.change === null ? "" : `, ${percent(change.change)}`;
  return `${format(metric, current)} (week before ${format(metric, previous)}${compared})`;
}

const TOTALS: [Metric, string][] = [
  ["spend", "Spend"],
  ["impressions", "Views"],
  ["frequency", "Average times each person saw the ads"],
  ["linkClicks", "Link clicks"],
  ["ctr", "Link click rate"],
  ["cpm", "Cost per 1,000 views"],
  ["leads", "Leads"],
  ["costPerLead", "Cost per lead"],
];
const CAMPAIGN_METRICS: [Metric, string][] = [
  ["spend", "spend"],
  ["linkClicks", "link clicks"],
  ["leads", "leads"],
  ["costPerLead", "cost per lead"],
];
const small = (c: Comparison, metric: Metric) =>
  c.smallNumbers && (metric === "leads" || metric === "costPerLead") && c.metrics[metric].current !== null ? " (small numbers)" : "";

function section<T>(heading: string, items: T[], line: (item: T) => string): string[] {
  if (!items.length) return [];
  const more = items.length - LIST_LIMIT;
  return ["", `## ${heading}`, ...items.slice(0, LIST_LIMIT).map((i) => `- ${line(i)}`), ...(more > 0 ? [`- and ${more} more`] : [])];
}

// The figures, without dates: date numbers would let an invented figure pass the check below.
function figures(a: Analysis, format: Format, nameOf: (c: { name: string }) => string): string[] {
  const tired = a.ads.filter((x) => x.verdict === "tired");
  const metricLine = (c: Comparison, [m, label]: [Metric, string]) => `${label} ${versus(m, c.metrics[m], format)}${small(c, m)}`;
  return [
    ...(a.account ? section("Totals", TOTALS, ([m, label]) => `${label}: ${versus(m, a.account!.metrics[m], format)}${small(a.account!, m)}`) : []),
    ...section("Campaigns", a.campaigns, (c) => `${nameOf(c)}: ${CAMPAIGN_METRICS.map((m) => metricLine(c, m)).join("; ")}`),
    ...section(
      "Needs attention",
      tired,
      (c) =>
        `${nameOf(c)}: shown ${format("frequency", c.metrics.frequency.current)} times per person, ` +
        `link click rate ${percent(c.metrics.ctr.change)}, cost per 1,000 views ${percent(c.metrics.cpm.change)}`,
    ),
    ...section("Too new to judge", a.ads.filter((x) => x.verdict === "too_new"), nameOf),
    ...section("Not enough data to judge", a.ads.filter((x) => x.verdict === "unknown"), nameOf),
  ];
}

const numbersIn = (s: string) => (s.match(/(?:\d[\d,]*)?\.?\d+/g) ?? []).map((n) => Number(n.replaceAll(",", "")));

// Amounts that can't be matched against the results: words, and numerals such as a one-half sign.
const UNCHECKABLE =
  /\b(?:doubl|tripl|quadrupl|halv)\w*|\b(?:half|twice|thrice|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|millions?)\b|(?![0-9])\p{N}/iu;

// Every number the model wrote must be one of the calculated figures. `facts` holds the figures
// without names, because a name such as "50% off" is not a result. Quoting a whole name is fine.
export function narrativeIsGrounded(n: Narrative, facts: string, names: string[] = []): boolean {
  let text = [n.explanation, ...n.suggestions].join("\n");
  for (const name of [...new Set(names)].filter((x) => /\p{L}/u.test(x)).sort((a, b) => b.length - a.length)) {
    const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "gu"), " ");
  }
  const known = new Set(numbersIn(facts));
  return !UNCHECKABLE.test(text) && numbersIn(text).every((x) => known.has(x));
}

// The model's reply, which must be {"explanation": string, "suggestions": string[]}.
export function parseNarrative(reply: string): Narrative {
  const raw: unknown = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
  const { explanation, suggestions } = (raw ?? {}) as Record<string, unknown>;
  if (typeof explanation !== "string" || !Array.isArray(suggestions) || !suggestions.every((s) => typeof s === "string"))
    throw new Error("the explanation is not in the expected shape");
  return { explanation, suggestions };
}

async function explained(explain: Explain, facts: string, calculated: string, names: string[]): Promise<Narrative | null> {
  try {
    const raw = await explain(facts);
    const n = {
      explanation: oneLine(raw.explanation, 1200),
      suggestions: raw.suggestions.map((s) => oneLine(s, 300)).filter(Boolean).slice(0, 5),
    };
    return n.explanation && narrativeIsGrounded(n, calculated, names) ? n : null;
  } catch {
    return null; // the figures are still worth showing
  }
}

function summaryOf(input: ReportInput, a: Analysis, format: Format): string {
  const week = `Meta Ads, ${input.current.since} to ${input.current.until}`;
  if (!a.account) return `${week}: account totals not reported.`;
  const part = (m: Metric, unit: string) => {
    const { current, change } = a.account!.metrics[m];
    return `${format(m, current)}${unit}${change === null ? "" : ` (${percent(change)})`}`;
  };
  const tired = a.ads.filter((x) => x.verdict === "tired").length;
  return (
    `${week}: spend ${part("spend", ` ${input.currency}`)}, link clicks ${part("linkClicks", "")}, leads ${part("leads", "")}. ` +
    `${tired === 0 ? "No ads" : tired === 1 ? "1 ad" : `${tired} ads`} flagged for attention.`
  );
}

export async function buildReport(opts: {
  env: Record<string, string | undefined>;
  now: Date;
  explain: Explain;
  fetchImpl?: typeof fetch;
}): Promise<Report> {
  const source = resolveSource(opts.env);
  const sample = source.mode === "sample";
  const input = source.mode === "live" ? await fetchReportInput(source.config, opts.now, opts.fetchImpl) : sampleReportInput(opts.now);
  const analysis = analyze(input, opts.now);
  const format = formatter(input.currency);
  const active = Boolean(analysis.account || analysis.campaigns.length || analysis.ads.length);

  const lines = figures(analysis, format, nameOf);
  const calculated = figures(analysis, format, () => "").join("\n");
  const names = [...analysis.campaigns, ...analysis.ads].map(nameOf);
  const narrative = active
    ? await explained(opts.explain, ["Last 7 full days compared with the 7 days before.", `Amounts in ${input.currency}.`, ...lines].join("\n"), calculated, names)
    : null;

  const title = "Meta Ads weekly report";
  const body = active
    ? [
        ...lines,
        "",
        "## What this suggests",
        ...(narrative
          ? [narrative.explanation, ...narrative.suggestions.map((s) => `- ${s}`)]
          : ["Explanation unavailable: the AI did not reply, or used a figure that is not in the results. The figures above are not affected."]),
        "",
        "## Notes",
        "- Leads from the last few days can still arrive, so recent lead numbers may rise.",
        `- "Not reported" means Meta sent no value. It does not mean zero.`,
        ...(analysis.ads.some((a) => a.verdict === "tired")
          ? ["- Ads aimed at returning visitors are normally shown more often, so a flagged ad of that kind may be fine."]
          : []),
      ]
    : ["", NO_ACTIVITY];
  const markdown = [
    ...(sample ? [SAMPLE_LABEL, ""] : []),
    `# ${title}`,
    `- Account: ${oneLine(input.accountName, 80) || "(no name)"}`,
    `- This week: ${input.current.since} to ${input.current.until}`,
    `- Week before: ${input.previous.since} to ${input.previous.until}`,
    `- Amounts in ${input.currency}, days in the ad account's time zone (${input.timezone})`,
    ...body,
    "",
  ].join("\n");

  const summary = active ? summaryOf(input, analysis, format) : `Meta Ads: ${NO_ACTIVITY}`;
  return {
    sample,
    slug: sample ? "sample-meta-ads-report" : "meta-ads-report",
    title: sample ? `${SAMPLE_LABEL}: ${title}` : title,
    markdown,
    summary: sample ? `${SAMPLE_LABEL}. ${summary}` : summary,
    // No "amount_usd" key: the CFO agent counts that as a discount (lib/agents/executives.ts).
    data: {
      sample,
      currency: input.currency,
      week: { since: input.current.since, until: input.current.until },
      previous_week: { since: input.previous.since, until: input.previous.until },
      totals: analysis.account?.metrics ?? null,
      needs_attention: analysis.ads.filter((a) => a.verdict === "tired").slice(0, LIST_LIMIT).map(nameOf),
      explanation: narrative?.explanation ?? null,
      suggestions: narrative?.suggestions ?? [],
      report: markdown,
    },
  };
}

// Read-only client for Meta's ad reporting (Insights). Its single export sends only GET requests
// to three addresses under one ad account, so it has no way to create, change or delete anything.
// Fields: https://developers.facebook.com/docs/marketing-api/reference/ad-report-run/insights
import { weekWindows, type ReportInput, type Row } from "./metrics.ts";
import type { LiveConfig } from "./source.ts";

const HOST = "https://graph.facebook.com";
const PAGE_SIZE = "500";
const MAX_PAGES = 20;
const TIMEOUT_MS = 20_000;

type Json = Record<string, unknown>;
type Level = "account" | "campaign" | "ad";
const LEVEL_FIELDS: Record<Level, string[]> = {
  account: [],
  campaign: ["campaign_id", "campaign_name"],
  ad: ["ad_id", "ad_name"],
};
const METRIC_FIELDS = ["spend", "impressions", "frequency", "inline_link_clicks", "actions"];

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");

// Meta sends numbers as strings. Anything absent or unreadable is null, not 0.
function num(v: unknown): number | null {
  if (typeof v !== "number" && (typeof v !== "string" || !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Meta's own error text is not repeated: it can echo parts of the request.
function errorMessage(code: number | null, status: number): string {
  if (code === 190) return "Meta says the access token is expired or invalid. Create a new one and update META_ADS_ACCESS_TOKEN.";
  if (code === 10 || (code !== null && code >= 200 && code <= 299))
    return "The Meta token does not have permission to read this ad account. It needs ads_read and access to the account.";
  if (code !== null && ([4, 17, 32, 613].includes(code) || (code >= 80000 && code <= 80014)))
    return "Meta's request limit was reached. Try again later.";
  if (code === 100) return "Meta did not accept the request. Check that META_AD_ACCOUNT_ID is right and that the token has access to that account.";
  if (code === 2635) return "Meta no longer supports this API version. Set META_GRAPH_API_VERSION to a newer one.";
  return `Meta refused the request (HTTP ${status}${code === null ? "" : `, code ${code}`}).`;
}

async function get(config: LiveConfig, path: string, params: Record<string, string>, fetchImpl: typeof fetch): Promise<Json> {
  const url = new URL(`${HOST}/${config.version}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${config.token}` },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("The report could not reach Meta. Check the server's internet connection and try again.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (isObject(body) && isObject(body.error)) throw new Error(errorMessage(num(body.error.code), res.status));
  if (!res.ok || !isObject(body)) throw new Error(`Meta sent an unreadable reply (HTTP ${res.status}).`);
  return body;
}

// Every page, or an error: a partial total would look like a drop.
async function getAll(config: LiveConfig, path: string, params: Record<string, string>, fetchImpl: typeof fetch): Promise<Json[]> {
  const rows: Json[] = [];
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await get(config, path, { ...params, limit: PAGE_SIZE, ...(after ? { after } : {}) }, fetchImpl);
    if (!Array.isArray(body.data)) throw new Error("Meta sent an unreadable reply (no results list).");
    rows.push(...body.data.filter(isObject));
    const paging = isObject(body.paging) ? body.paging : {};
    // `next` is only a sign that more exists: it can carry the token, so it is never followed.
    if (!paging.next) return rows;
    after = isObject(paging.cursors) ? text(paging.cursors.after) : "";
    if (!after) throw new Error("Meta's results are incomplete: the next page has no cursor.");
  }
  throw new Error(`Meta returned too many results (over ${MAX_PAGES} pages), so no report was made.`);
}

function toRow(level: Level, r: Json): Row {
  // Only "lead": Meta's other lead types overlap with it and would count people twice.
  const lead = Array.isArray(r.actions) ? r.actions.filter(isObject).find((a) => a.action_type === "lead") : undefined;
  return {
    id: level === "account" ? "account" : text(r[`${level}_id`]),
    name: level === "account" ? "Account" : text(r[`${level}_name`]),
    spend: num(r.spend),
    impressions: num(r.impressions),
    frequency: num(r.frequency),
    linkClicks: num(r.inline_link_clicks),
    leads: num(lead?.value),
  };
}

export async function fetchReportInput(config: LiveConfig, now: Date, fetchImpl: typeof fetch = fetch): Promise<ReportInput> {
  const account = await get(config, config.accountId, { fields: "name,currency,timezone_name" }, fetchImpl);
  const currency = text(account.currency);
  const timezone = text(account.timezone_name);
  if (!currency || !timezone) throw new Error("Meta did not report the ad account's currency or time zone.");

  const insights = async (level: Level, range: { since: string; until: string }) =>
    (
      await getAll(
        config,
        `${config.accountId}/insights`,
        { level, fields: [...LEVEL_FIELDS[level], ...METRIC_FIELDS].join(","), time_range: JSON.stringify(range) },
        fetchImpl,
      )
    ).map((r) => toRow(level, r));
  const week = async (range: { since: string; until: string }) => {
    const [total, campaigns, ads] = await Promise.all([insights("account", range), insights("campaign", range), insights("ad", range)]);
    return { ...range, account: total[0] ?? null, campaigns, ads };
  };

  const windows = weekWindows(now, timezone);
  const [current, previous, ads] = await Promise.all([
    week(windows.current),
    week(windows.previous),
    getAll(config, `${config.accountId}/ads`, { fields: "id,effective_status,created_time" }, fetchImpl),
  ]);
  return {
    accountName: text(account.name),
    currency,
    timezone,
    current,
    previous,
    ads: ads.map((a) => ({ id: text(a.id), status: text(a.effective_status), createdAt: text(a.created_time) })),
  };
}

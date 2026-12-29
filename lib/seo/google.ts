// Google data for the SEO bot: PageSpeed Insights (works without a key, but Google
// limits keyless calls heavily) and Search Console through a service account.
// Fixed public Google endpoints only. The analysis functions are pure.
import { createSign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

// ---------- PageSpeed Insights / Core Web Vitals ----------

export type Vital = { value: number; unit: "ms" | ""; rating: "good" | "needs improvement" | "poor" };
export type SpeedResult = {
  url: string;
  device: "mobile" | "desktop";
  lab_score: number | null;
  field: "page" | "site" | "none";
  vitals: { lcp?: Vital; inp?: Vital; cls?: Vital };
  lab: { lcp_ms: number | null; tbt_ms: number | null; cls: number | null };
  opportunities: Array<{ title: string; saves: string }>;
};

const LIMITS = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] } as const;
export const rate = (k: keyof typeof LIMITS, v: number): Vital["rating"] => (v <= LIMITS[k][0] ? "good" : v <= LIMITS[k][1] ? "needs improvement" : "poor");

type Psi = {
  loadingExperience?: { origin_fallback?: boolean; metrics?: Record<string, { percentile?: number }> };
  lighthouseResult?: {
    categories?: { performance?: { score?: number | null } };
    audits?: Record<string, { title?: string; numericValue?: number; score?: number | null; displayValue?: string; details?: { type?: string; overallSavingsMs?: number } }>;
  };
};

export function parsePsi(url: string, device: SpeedResult["device"], raw: unknown): SpeedResult {
  const d = raw as Psi;
  const m = d.loadingExperience?.metrics ?? {};
  const pick = (k: string) => m[k]?.percentile;
  const vitals: SpeedResult["vitals"] = {};
  const lcp = pick("LARGEST_CONTENTFUL_PAINT_MS");
  const inp = pick("INTERACTION_TO_NEXT_PAINT");
  const cls = pick("CUMULATIVE_LAYOUT_SHIFT_SCORE");
  if (lcp !== undefined) vitals.lcp = { value: lcp, unit: "ms", rating: rate("lcp", lcp) };
  if (inp !== undefined) vitals.inp = { value: inp, unit: "ms", rating: rate("inp", inp) };
  // The API reports CLS multiplied by 100.
  if (cls !== undefined) vitals.cls = { value: cls / 100, unit: "", rating: rate("cls", cls / 100) };
  const a = d.lighthouseResult?.audits ?? {};
  const num = (k: string) => (typeof a[k]?.numericValue === "number" ? Math.round(a[k].numericValue! * 1000) / 1000 : null);
  const score = d.lighthouseResult?.categories?.performance?.score;
  return {
    url,
    device,
    lab_score: typeof score === "number" ? Math.round(score * 100) : null,
    field: Object.keys(vitals).length ? (d.loadingExperience?.origin_fallback ? "site" : "page") : "none",
    vitals,
    lab: { lcp_ms: num("largest-contentful-paint"), tbt_ms: num("total-blocking-time"), cls: num("cumulative-layout-shift") },
    opportunities: Object.values(a)
      .filter((x) => (x.details?.overallSavingsMs ?? 0) >= 100)
      .sort((x, y) => (y.details?.overallSavingsMs ?? 0) - (x.details?.overallSavingsMs ?? 0))
      .slice(0, 8)
      .map((x) => ({ title: x.title ?? "", saves: `${Math.round(x.details!.overallSavingsMs!)} ms` })),
  };
}

export async function fetchSpeed(url: string, device: SpeedResult["device"]): Promise<SpeedResult> {
  const key = process.env.GOOGLE_API_KEY?.trim();
  const q = new URLSearchParams({ url, strategy: device, category: "performance", ...(key ? { key } : {}) });
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(90_000) });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (res.status === 429) throw new Error(`Google's PageSpeed limit is used up${key ? "" : ". Add a free GOOGLE_API_KEY to .env.local (enable the PageSpeed Insights API)"}`);
  if (!res.ok) throw new Error(`PageSpeed Insights answered ${res.status}: ${(body.error?.message ?? "").slice(0, 200)}`);
  return parsePsi(url, device, body);
}

// ---------- Search Console ----------

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };

export function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GSC_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  let sa: Partial<ServiceAccount>;
  try {
    sa = JSON.parse(raw.startsWith("{") ? raw : existsSync(raw) ? readFileSync(raw, "utf8") : "");
  } catch {
    throw new Error("GSC_SERVICE_ACCOUNT_JSON must be the service account's JSON or the path to that file");
  }
  if (!sa.client_email || !sa.private_key) throw new Error("GSC_SERVICE_ACCOUNT_JSON has no client_email or private_key");
  return sa as ServiceAccount;
}

export function signedJwt(sa: ServiceAccount, scope: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: nowSec, exp: nowSec + 3600 })}`;
  return `${head}.${createSign("RSA-SHA256").update(head).sign(sa.private_key).toString("base64url")}`;
}

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };

export async function gscClient(sa: ServiceAccount) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signedJwt(sa, "https://www.googleapis.com/auth/webmasters.readonly") }),
    signal: AbortSignal.timeout(20_000),
  });
  const tok = (await res.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
  if (!tok.access_token) throw new Error(`Google refused the service account: ${tok.error_description ?? res.status}`);
  return async (site: string, startDate: string, endDate: string, dimensions: string[]): Promise<GscRow[]> => {
    const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ startDate, endDate, dimensions, rowLimit: 5000 }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await r.json().catch(() => ({}))) as { rows?: GscRow[]; error?: { message?: string } };
    if (!r.ok) throw new Error(`Search Console answered ${r.status}: ${(body.error?.message ?? "").slice(0, 200)}. Add ${sa.client_email} as a user of ${site} in Search Console`);
    return body.rows ?? [];
  };
}

export function analyzeGsc(now: { pages: GscRow[]; queries: GscRow[]; pairs: GscRow[] }, before: { pages: GscRow[] }) {
  const sum = (rows: GscRow[]) => ({ clicks: rows.reduce((n, r) => n + r.clicks, 0), impressions: rows.reduce((n, r) => n + r.impressions, 0) });
  const prev = new Map(before.pages.map((r) => [r.keys[0], r]));
  const cur = new Map(now.pages.map((r) => [r.keys[0], r]));
  const losing = before.pages
    .filter((r) => r.clicks >= 10)
    .map((r) => ({ page: r.keys[0], before: r.clicks, now: cur.get(r.keys[0])?.clicks ?? 0 }))
    .map((r) => ({ ...r, change_pct: Math.round(((r.now - r.before) / r.before) * 100) }))
    .filter((r) => r.change_pct <= -20)
    .sort((a, b) => a.now - a.before - (b.now - b.before))
    .slice(0, 20);
  const row = (r: GscRow) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr_pct: Math.round(r.ctr * 1000) / 10, position: Math.round(r.position * 10) / 10 });
  const striking = now.queries.filter((r) => r.position > 3.5 && r.position <= 15 && r.impressions >= 50).sort((a, b) => b.impressions - a.impressions).slice(0, 20).map(row);
  const low_ctr = now.queries.filter((r) => r.position <= 5 && r.impressions >= 200 && r.ctr < 0.015).sort((a, b) => b.impressions - a.impressions).slice(0, 20).map(row);
  const byQuery = new Map<string, GscRow[]>();
  for (const r of now.pairs) byQuery.set(r.keys[0], [...(byQuery.get(r.keys[0]) ?? []), r]);
  const competing = [...byQuery]
    .map(([query, rows]) => {
      const total = sum(rows).impressions;
      return { query, impressions: total, pages: rows.filter((r) => total >= 50 && r.impressions / total >= 0.15).map((r) => r.keys[1]) };
    })
    .filter((q) => q.pages.length > 1)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 20);
  return { totals: sum(now.pages), previous: sum([...prev.values()]), losing, striking, low_ctr, competing };
}

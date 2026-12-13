// News and mention parsing for monitor_news_and_mentions: Google News RSS,
// GDELT DOC 2.0 (artlist + timelinevol), dedupe, daily volume and z-score
// spike detection. Pure functions, no IO.

export type Article = { title: string; url: string; source: string; published_at: string; origin: "google_news" | "gdelt" };

const decodeXml = (s: string) =>
  s
    .replace(/^\s*<!\[CDATA\[/, "")
    .replace(/\]\]>\s*$/, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

function isoOrEmpty(raw: string): string {
  const t = Date.parse(raw);
  return Number.isNaN(t) ? "" : new Date(t).toISOString();
}

// RSS 2.0 <item>s: title, link, pubDate, <source url="">Name</source>.
export function parseGoogleNewsRss(xml: string): Article[] {
  const out: Article[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const get = (name: string) => {
      const r = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
      return r ? decodeXml(r[1]) : "";
    };
    const source = get("source");
    let title = get("title");
    // Google News appends " - Source Name" to titles.
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
    const url = get("link");
    if (!title || !url) continue;
    out.push({ title, url, source, published_at: isoOrEmpty(get("pubDate")), origin: "google_news" });
  }
  return out;
}

// GDELT seendate "20261210T153000Z" -> ISO.
export function gdeltDate(raw: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(String(raw).trim());
  if (!m) return "";
  return `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}.000Z`;
}

export function parseGdeltArtlist(body: unknown): Article[] {
  const arts = (body as { articles?: unknown })?.articles;
  if (!Array.isArray(arts)) return [];
  return arts
    .map((a) => a as { url?: string; title?: string; domain?: string; seendate?: string })
    .filter((a) => a.url && a.title)
    .map((a) => ({ title: String(a.title).trim(), url: String(a.url), source: String(a.domain ?? ""), published_at: gdeltDate(String(a.seendate ?? "")), origin: "gdelt" as const }));
}

// timelinevol: {timeline: [{series, data: [{date, value}]}]}; averaged per UTC day.
export function parseGdeltTimeline(body: unknown): Array<{ date: string; value: number }> {
  const series = (body as { timeline?: Array<{ data?: Array<{ date?: string; value?: number }> }> })?.timeline?.[0]?.data;
  if (!Array.isArray(series)) return [];
  const byDay = new Map<string, { sum: number; n: number }>();
  for (const p of series) {
    const iso = gdeltDate(String(p.date ?? ""));
    if (!iso || typeof p.value !== "number") continue;
    const d = iso.slice(0, 10);
    const cur = byDay.get(d) ?? { sum: 0, n: 0 };
    cur.sum += p.value;
    cur.n++;
    byDay.set(d, cur);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, value: Math.round((v.sum / v.n) * 10000) / 10000 }));
}

const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const urlKey = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();

// Same article from two feeds (or syndicated copies) counts once: by URL, then by title.
export function dedupeArticles(list: Article[]): Article[] {
  const urls = new Set<string>();
  const titles = new Set<string>();
  const out: Article[] = [];
  for (const a of list) {
    const u = urlKey(a.url);
    const t = titleKey(a.title);
    if (urls.has(u) || (t && titles.has(t))) continue;
    urls.add(u);
    if (t) titles.add(t);
    out.push(a);
  }
  return out;
}

// One bucket per UTC day for the `days` days ending at `now` (zeros included).
export function dailyCounts(isoDates: string[], days: number, now = new Date()): Array<{ date: string; value: number }> {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const series: Array<{ date: string; value: number }> = [];
  const idx = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    idx.set(d, series.length);
    series.push({ date: d, value: 0 });
  }
  for (const iso of isoDates) {
    const i = idx.get(String(iso).slice(0, 10));
    if (i !== undefined) series[i].value++;
  }
  return series;
}

export type Spike = { date: string; value: number; trailing_mean: number; z: number };

// A point is a spike when its z-score against the previous `window` points is
// at least `threshold`. `minStd` keeps flat count series (std 0) from turning
// any single mention into an infinite z.
export function detectSpikes(
  series: Array<{ date: string; value: number }>,
  opts: { window?: number; threshold?: number; minStd?: number; minValue?: number } = {},
): Spike[] {
  const window = opts.window ?? 7;
  const threshold = opts.threshold ?? 2;
  const minStd = opts.minStd ?? 1;
  const minValue = opts.minValue ?? 0;
  const out: Spike[] = [];
  for (let i = 3; i < series.length; i++) {
    const prev = series.slice(Math.max(0, i - window), i).map((p) => p.value);
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length;
    const std = Math.sqrt(prev.reduce((a, b) => a + (b - mean) ** 2, 0) / prev.length);
    const z = (series[i].value - mean) / Math.max(std, minStd);
    if (z >= threshold && series[i].value > minValue) {
      out.push({ date: series[i].date, value: series[i].value, trailing_mean: Math.round(mean * 100) / 100, z: Math.round(z * 100) / 100 });
    }
  }
  return out;
}

// Monday-start ISO week buckets for a list of dates.
export function weeklyCounts(isoDates: string[]): Array<{ week: string; value: number }> {
  const m = new Map<string, number>();
  for (const iso of isoDates) {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) continue;
    const d = new Date(t);
    const day = (d.getUTCDay() + 6) % 7;
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
    m.set(monday, (m.get(monday) ?? 0) + 1);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, value]) => ({ week, value }));
}

export function topSources(list: Article[], n = 10): Array<{ source: string; count: number }> {
  const m = new Map<string, number>();
  for (const a of list) if (a.source) m.set(a.source, (m.get(a.source) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([source, count]) => ({ source, count }));
}

// Sitemap snapshots, diffs and topic content gaps for detect_site_changes and
// content_gap_analysis. Pure functions, no network. Term counting follows
// advertools' word_frequency idea (absolute frequency of unigrams/bigrams),
// applied to URL slugs and any sitemap titles.
import { gunzipSync } from "node:zlib";

export const MAX_SITEMAP_URLS = 50_000;

export type SitemapEntry = { loc: string; lastmod?: string; title?: string };

// When the earlier read was cut short, a URL missing from it is not proof of a
// new page. Keep only the unseen URLs the site itself dates on or after that day.
export function trustedEntries(prev: Record<string, string>, since: string, entries: SitemapEntry[]): SitemapEntry[] {
  return entries.filter((e) => e.loc in prev || (e.lastmod ?? "").slice(0, 10) >= since.slice(0, 10));
}

// A gzipped sitemap may not inflate past this (a small hostile .gz can expand to gigabytes).
export const MAX_SITEMAP_INFLATED_BYTES = 100 * 1024 * 1024;

// Gzipped sitemaps (.xml.gz, or any body starting with the gzip magic bytes)
// are inflated; everything else is read as UTF-8.
export function decodeSitemapBytes(bytes: Uint8Array, maxInflated = MAX_SITEMAP_INFLATED_BYTES): string {
  const buf = Buffer.from(bytes);
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      return gunzipSync(buf, { maxOutputLength: maxInflated }).toString("utf8");
    } catch (err) {
      if (err instanceof RangeError) throw new Error(`gzipped sitemap inflates to more than ${Math.round(maxInflated / 1024 / 1024)} MB; skipped`);
      throw err;
    }
  }
  return buf.toString("utf8");
}

const unwrap = (s: string) => s.replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "").replace(/&amp;/g, "&").trim();

// <url> / <sitemap> blocks with loc + lastmod (+ news/image/video title when given).
export function parseSitemapEntries(xml: string): { sitemaps: string[]; entries: SitemapEntry[] } {
  const body = xml.replace(/^﻿/, "").replace(/<!--[\s\S]*?-->/g, "");
  const tag = (block: string, name: string) => {
    const m = block.match(new RegExp(`<(?:[\\w.-]+:)?${name}>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}>`, "i"));
    return m ? unwrap(m[1]) : undefined;
  };
  if (/<(?:[\w.-]+:)?sitemapindex\b/i.test(body)) {
    const sitemaps = [...body.matchAll(/<(?:[\w.-]+:)?sitemap>([\s\S]*?)<\/(?:[\w.-]+:)?sitemap>/gi)].map((m) => tag(m[1], "loc")).filter((x): x is string => !!x);
    return { sitemaps, entries: [] };
  }
  if (/<(?:[\w.-]+:)?urlset\b/i.test(body)) {
    const entries: SitemapEntry[] = [];
    for (const m of body.matchAll(/<(?:[\w.-]+:)?url>([\s\S]*?)<\/(?:[\w.-]+:)?url>/gi)) {
      const loc = tag(m[1], "loc");
      if (!loc) continue;
      const e: SitemapEntry = { loc };
      const lastmod = tag(m[1], "lastmod");
      if (lastmod) e.lastmod = lastmod;
      const title = tag(m[1], "title");
      if (title) e.title = title;
      entries.push(e);
      if (entries.length >= MAX_SITEMAP_URLS) break;
    }
    return { sitemaps: [], entries };
  }
  if (!/<[a-z]/i.test(body)) return { sitemaps: [], entries: (body.match(/https?:\/\/[^\s<"]+/g) ?? []).map((loc) => ({ loc })) };
  return { sitemaps: [], entries: [] };
}

export function normalizeLoc(loc: string): string {
  try {
    const u = new URL(loc.trim());
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    return u.toString().replace(/\/$/, "");
  } catch {
    return loc.trim();
  }
}

export function firstSegment(loc: string): string {
  try {
    const seg = new URL(loc).pathname.split("/").filter(Boolean)[0];
    return seg ? `/${seg.toLowerCase()}` : "/";
  } catch {
    return "/";
  }
}

export type SitemapDiff = {
  added: string[];
  removed: string[];
  updated: string[];
  by_section: Record<string, { added: number; removed: number; updated: number }>;
};

// prev: normalized loc -> lastmod ("" when none), as stored in the last snapshot.
// complete=false (a sitemap file failed or the URL cap was hit): a URL missing from
// `next` may just be unread, so nothing is reported as removed.
export function diffSitemaps(prev: Record<string, string>, next: SitemapEntry[], complete = true): SitemapDiff {
  const nextMap = sitemapMap(next);
  const diff: SitemapDiff = { added: [], removed: [], updated: [], by_section: {} };
  const bump = (loc: string, k: "added" | "removed" | "updated") => {
    const s = firstSegment(loc);
    diff.by_section[s] ??= { added: 0, removed: 0, updated: 0 };
    diff.by_section[s][k]++;
    diff[k].push(loc);
  };
  for (const [loc, lastmod] of Object.entries(nextMap)) {
    if (!(loc in prev)) bump(loc, "added");
    else if (lastmod && prev[loc] && lastmod !== prev[loc]) bump(loc, "updated");
  }
  if (complete) for (const loc of Object.keys(prev)) if (!(loc in nextMap)) bump(loc, "removed");
  return diff;
}

// URLs to store as the next baseline. After an incomplete read the previous
// URLs are carried forward, so the unread part is neither "removed" now nor
// "new" on the next complete run.
export function nextSitemapSnapshot(prev: Record<string, string> | null, next: SitemapEntry[], complete: boolean): Record<string, string> {
  const nextMap = sitemapMap(next);
  if (complete || !prev) return nextMap;
  return Object.fromEntries(Object.entries({ ...prev, ...nextMap }).slice(0, MAX_SITEMAP_URLS));
}

export function sitemapMap(entries: SitemapEntry[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const e of entries.slice(0, MAX_SITEMAP_URLS)) m[normalizeLoc(e.loc)] = e.lastmod ?? "";
  return m;
}

const STOP = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by", "at", "from", "is", "are", "it", "its", "your", "our",
  "how", "what", "why", "when", "where", "which", "who", "you", "we", "vs", "do", "does", "can", "be", "this", "that", "my", "about",
  "www", "html", "htm", "php", "aspx", "amp", "index", "page", "pages", "blog", "blogs", "post", "posts", "category", "tag", "tags",
  "author", "en", "us", "uk", "new", "best", "top", "guide", "complete", "ultimate", "step", "ways", "tips",
  "much", "many", "more", "most", "have", "has", "like", "own", "need", "get", "make", "should", "will", "are", "into", "than",
]);
const SKIP_PATH = /\/(tag|tags|author|category|categories|page|feed|wp-content|cdn-cgi|search)(\/|$)/i;

export function termTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/%[0-9a-f]{2}/gi, " ")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t));
}

// Unigram + bigram absolute frequencies over a site's URL slugs and titles,
// with one example URL per term.
export function siteTerms(entries: SitemapEntry[]): Map<string, { freq: number; example: string }> {
  const terms = new Map<string, { freq: number; example: string }>();
  for (const e of entries) {
    let path = "";
    try {
      path = new URL(e.loc).pathname;
    } catch {
      continue;
    }
    if (SKIP_PATH.test(path)) continue;
    const slug = path.split("/").filter(Boolean).pop() ?? "";
    for (const text of [slug, e.title ?? ""]) {
      const toks = termTokens(text);
      const grams = [...toks, ...toks.slice(1).map((t, i) => `${toks[i]} ${t}`)];
      for (const g of new Set(grams)) {
        const cur = terms.get(g);
        if (cur) cur.freq++;
        else terms.set(g, { freq: 1, example: e.loc });
      }
    }
  }
  return terms;
}

export type GapTopic = { term: string; competitors: string[]; competitor_freq: number; examples: string[] };

// Terms that at least `minCompetitors` competitor sitemaps use and ours never does,
// ranked by how many competitors cover them, then total frequency. Bigrams are
// listed before unigrams at equal rank (they are more specific topics).
export function contentGaps(
  ours: SitemapEntry[],
  competitors: Array<{ domain: string; entries: SitemapEntry[] }>,
  opts: { minCompetitors?: number; limit?: number } = {},
): GapTopic[] {
  const min = Math.max(1, Math.min(opts.minCompetitors ?? 2, competitors.length));
  const ourTerms = siteTerms(ours);
  const agg = new Map<string, GapTopic>();
  for (const c of competitors) {
    for (const [term, v] of siteTerms(c.entries)) {
      if (ourTerms.has(term)) continue;
      const g = agg.get(term) ?? { term, competitors: [], competitor_freq: 0, examples: [] };
      if (!g.competitors.includes(c.domain)) {
        g.competitors.push(c.domain);
        g.examples.push(v.example);
      }
      g.competitor_freq += v.freq;
      agg.set(term, g);
    }
  }
  const kept = [...agg.values()].filter((g) => g.competitors.length >= min && g.competitor_freq >= 2);
  // A single word is noise ("south", "wash") when it is short or only part of a
  // listed two-word topic ("south africa", "car wash").
  const bigramWords = new Set(kept.filter((g) => g.term.includes(" ")).flatMap((g) => g.term.split(" ")));
  return kept
    .filter((g) => g.term.includes(" ") || (g.term.length >= 4 && !bigramWords.has(g.term)))
    .sort(
      (a, b) =>
        b.competitors.length - a.competitors.length ||
        (b.term.includes(" ") ? 1 : 0) - (a.term.includes(" ") ? 1 : 0) ||
        b.competitor_freq - a.competitor_freq ||
        a.term.localeCompare(b.term),
    )
    .slice(0, opts.limit ?? 40);
}

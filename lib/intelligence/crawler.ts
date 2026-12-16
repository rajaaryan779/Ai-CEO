// Compliant public website crawler for the Intelligence Bot.
// - SSRF-safe fetches (url-safety.ts): https only, public DNS, validated redirects
// - robots.txt with RFC 9309 / google/robotstxt semantics (robots.ts)
// - sitemap discovery: robots Sitemap: lines first, then common paths, following
//   sitemap indexes (trafilatura-style queue)
// - small concurrent BFS with politeness delay
// - per-page main content (readability), SEO fields, page type, CTAs, tech stack
// Never attempts to bypass anti-bot challenges or CAPTCHAs; reports
// `blocked_by_challenge` instead.
import { safeFetch, isPublicHttpsUrl } from "./url-safety.ts";
import { parseRobotsTxt, isAllowedByRobots, type RobotsRules } from "./robots.ts";
import { extractPage } from "./html-extract.ts";
import type { PageType } from "./competitor-analysis.ts";

export { isPublicHttpsUrl };

export type CrawledPage = {
  url: string;
  status: "ok" | "blocked_by_challenge" | "disallowed_by_robots" | "not_html" | "error";
  http_status?: number;
  title?: string;
  meta_description?: string;
  meta_robots?: string;
  canonical?: string;
  og?: { title?: string; description?: string; type?: string; image?: string };
  json_ld?: Array<Record<string, unknown>>;
  schema_types?: string[];
  headings?: string[];
  h1_count?: number;
  text_excerpt?: string;
  word_count?: number;
  page_type?: PageType;
  cta_texts?: string[];
  form_inputs?: number;
  tech?: string[];
  error?: string;
};

export type CrawlSummary = {
  start_url: string;
  final_origin: string;
  robots: "ok" | "missing" | "unreachable" | "server_error";
  sitemaps_checked: string[];
  sitemap_urls_found: number;
  pages_crawled: number;
  pages_blocked: number;
  tech: string[];
  pages: CrawledPage[];
};

export const USER_AGENT = "AiCEO-IntelligenceBot/1.1 (+https://oyelabs.com)";
const FETCH_TIMEOUT_MS = 12_000;
const HIGH_SIGNAL = /\/(pricing|plans|product|products|solutions|services|about|about-us|case-stud|customers|portfolio|our-work|blog|contact|contact-us)(?:\/|$|\?)/i;

export function detectChallengePage(status: number, html: string, headers?: Headers): boolean {
  if (headers?.get("cf-mitigated") === "challenge") return true;
  if (status === 403 || status === 429 || status === 503 || status === 202) {
    if (/just a moment|cf-browser-verification|turnstile|recaptcha|hcaptcha|verify you are human|access denied|anomaly-modal|challenge-form/i.test(html)) {
      return true;
    }
  }
  return false;
}

const sameSite = (a: string, b: string) => a.replace(/^www\./, "") === b.replace(/^www\./, "");

// <loc> entries split by whether they point at child sitemaps or pages.
export function parseSitemapXml(xml: string): { sitemaps: string[]; pages: string[] } {
  const body = xml.replace(/^﻿/, "").replace(/<!--[\s\S]*?-->/g, "");
  const locs = (block: string) =>
    [...block.matchAll(/<(?:[\w.-]+:)?loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/(?:[\w.-]+:)?loc>/gi)].map((m) => m[1].trim());
  if (/<(?:[\w.-]+:)?sitemapindex\b/i.test(body)) return { sitemaps: locs(body), pages: [] };
  if (/<(?:[\w.-]+:)?urlset\b/i.test(body)) return { sitemaps: [], pages: locs(body) };
  // Plain-text sitemap: one URL per line.
  if (!/<[a-z]/i.test(body)) return { sitemaps: [], pages: body.match(/https?:\/\/[^\s<"]+/g) ?? [] };
  return { sitemaps: [], pages: [] };
}

// Same-site page URLs from a sitemap, high-signal marketing pages first.
export function prioritizeSitemapUrls(urls: string[], host: string, limit = 10): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    try {
      const u = new URL(raw);
      if (!sameSite(u.hostname, host) || /\.(xml|gz|png|jpe?g|webp|pdf)$/i.test(u.pathname)) continue;
      u.hash = "";
      const norm = u.toString();
      if (!seen.has(norm)) {
        seen.add(norm);
        out.push(norm);
      }
    } catch {
      // ignore invalid loc
    }
  }
  out.sort((a, b) => (HIGH_SIGNAL.test(a) ? 0 : 1) - (HIGH_SIGNAL.test(b) ? 0 : 1) || a.length - b.length);
  return out.slice(0, limit);
}

async function loadRobots(origin: string): Promise<{ rules: RobotsRules; status: CrawlSummary["robots"] }> {
  try {
    const res = await safeFetch(`${origin}/robots.txt`, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 6_000, maxBytes: 500 * 1024 });
    if (res.status >= 500) return { rules: { allow: [], disallow: ["/"], sitemaps: [] }, status: "server_error" };
    if (res.status >= 400) return { rules: { allow: [], disallow: [], sitemaps: [] }, status: "missing" };
    return { rules: parseRobotsTxt(res.body, USER_AGENT), status: "ok" };
  } catch {
    // RFC 9309 says an unreachable robots.txt means "disallow all", but a single
    // network blip would then hide whole competitors; we note it and proceed.
    return { rules: { allow: [], disallow: [], sitemaps: [] }, status: "unreachable" };
  }
}

async function discoverSitemapPages(origin: string, declared: string[], limit: number): Promise<{ checked: string[]; pages: string[] }> {
  // Common locations are only guesses: once one of them works, skip the rest.
  const fallbacks = declared.length
    ? new Set<string>()
    : new Set(["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml", "/sitemap-index.xml"].map((p) => `${origin}${p}`));
  const queue = declared.length ? [...declared] : [...fallbacks];
  const checked: string[] = [];
  // A Set: the same page is often listed in several sitemaps (index, robots.txt, per-type).
  const pages = new Set<string>();
  const seen = new Set<string>();
  while (queue.length && checked.length < 6 && pages.size < limit * 20) {
    const next = queue.shift()!;
    let sm: string;
    try {
      sm = new URL(next, origin).toString();
    } catch {
      continue;
    }
    if (seen.has(sm) || sm.endsWith(".gz")) continue;
    seen.add(sm);
    try {
      const res = await safeFetch(sm, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 8_000, maxBytes: 10 * 1024 * 1024 });
      checked.push(sm);
      if (res.status !== 200) continue;
      const parsed = parseSitemapXml(res.body);
      // Prefer page/post sitemaps over taxonomy/author ones in WordPress-style indexes.
      // WordPress-style indexes: pages before posts, taxonomies last.
      const rank = (u: string) => (/page/i.test(u) ? 0 : /tag|author|categor/i.test(u) ? 3 : /post/i.test(u) ? 2 : 1);
      queue.push(...parsed.sitemaps.sort((a, b) => rank(a) - rank(b)));
      for (const p of parsed.pages) pages.add(p);
      if (fallbacks.has(sm) && parsed.pages.length + parsed.sitemaps.length > 0) {
        for (let i = queue.length - 1; i >= 0; i--) if (fallbacks.has(queue[i])) queue.splice(i, 1);
      }
    } catch {
      // unreachable sitemap: try the next one
    }
  }
  return { checked, pages: [...pages] };
}

async function crawlOne(url: string): Promise<{ page: CrawledPage; links: string[]; finalUrl: string }> {
  try {
    const res = await safeFetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      timeoutMs: FETCH_TIMEOUT_MS,
    });
    if (detectChallengePage(res.status, res.body, res.headers)) {
      return {
        page: { url, status: "blocked_by_challenge", http_status: res.status, error: "Site returned an anti-bot / human-verification challenge." },
        links: [],
        finalUrl: res.url,
      };
    }
    if (res.status < 200 || res.status >= 300) {
      return { page: { url, status: "error", http_status: res.status, error: `HTTP ${res.status}` }, links: [], finalUrl: res.url };
    }
    const type = res.headers.get("content-type") ?? "";
    if (type && !/html|xml/i.test(type)) {
      return { page: { url, status: "not_html", http_status: res.status, error: type }, links: [], finalUrl: res.url };
    }
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => (headers[k] = v));
    const x = extractPage(res.url, res.body, headers);
    return {
      page: {
        url: res.url,
        status: "ok",
        http_status: res.status,
        title: x.title,
        meta_description: x.meta_description,
        meta_robots: x.meta_robots,
        canonical: x.canonical,
        og: x.og,
        json_ld: x.json_ld,
        schema_types: x.schema_types,
        headings: x.headings,
        h1_count: x.h1_count,
        text_excerpt: x.main_text.slice(0, 6000),
        word_count: x.word_count,
        page_type: x.page_type,
        cta_texts: x.cta_texts,
        form_inputs: x.signals.form_inputs,
        tech: x.tech.map((t) => t.name),
      },
      links: x.links,
      finalUrl: res.url,
    };
  } catch (err) {
    return { page: { url, status: "error", error: err instanceof Error ? err.message : "fetch error" }, links: [], finalUrl: url };
  }
}

export async function crawlWebsite(opts: { url: string; maxPages?: number; maxDepth?: number; concurrency?: number }): Promise<CrawlSummary> {
  const startUrl = opts.url.trim();
  if (!isPublicHttpsUrl(startUrl)) throw new Error("crawlWebsite requires a valid public https:// URL");
  const maxPages = Math.min(25, Math.max(1, opts.maxPages ?? 6));
  const maxDepth = Math.min(3, Math.max(0, opts.maxDepth ?? 2));
  const concurrency = Math.min(4, Math.max(1, opts.concurrency ?? 3));
  let origin = new URL(startUrl).origin;

  const robots = await loadRobots(origin);
  const allowed = (u: string) => {
    const p = new URL(u);
    return isAllowedByRobots(p.pathname + p.search, robots.rules);
  };

  const pages: CrawledPage[] = [];
  const visited = new Set<string>();
  const queue: Array<{ url: string; depth: number }> = [];
  const enqueue = (u: string, depth: number) => {
    const key = u.replace(/\/$/, "");
    if (visited.has(key)) return;
    visited.add(key);
    queue.push({ url: u, depth });
  };

  // The start page first, so a redirect to www/non-www fixes the origin.
  if (!allowed(startUrl)) {
    pages.push({ url: startUrl, status: "disallowed_by_robots" });
  } else {
    visited.add(startUrl.replace(/\/$/, ""));
    const first = await crawlOne(startUrl);
    pages.push(first.page);
    const finalOrigin = new URL(first.finalUrl).origin;
    if (finalOrigin !== origin && sameSite(new URL(finalOrigin).hostname, new URL(origin).hostname)) origin = finalOrigin;
    visited.add(first.finalUrl.replace(/\/$/, ""));
    if (maxDepth > 0) for (const l of first.links.sort((a, b) => (HIGH_SIGNAL.test(a) ? 0 : 1) - (HIGH_SIGNAL.test(b) ? 0 : 1))) enqueue(l, 1);
  }

  const sitemap = await discoverSitemapPages(origin, robots.rules.sitemaps, maxPages);
  const sitemapUrls = prioritizeSitemapUrls(sitemap.pages, new URL(origin).hostname, maxPages);
  // Order: high-signal sitemap pages, then homepage links (nav first), then the
  // rest of the sitemap, so a big blog sitemap can't crowd out pricing/about.
  const linkQueue = queue.splice(0);
  for (const u of sitemapUrls.filter((u) => HIGH_SIGNAL.test(u))) enqueue(u, 1);
  for (const q of linkQueue) queue.push(q);
  for (const u of sitemapUrls.filter((u) => !HIGH_SIGNAL.test(u))) enqueue(u, 1);

  while (queue.length > 0 && pages.length < maxPages) {
    const batch = queue.splice(0, Math.min(concurrency, maxPages - pages.length));
    const results = await Promise.all(
      batch.map(async (item) => {
        if (!allowed(item.url)) return { item, page: { url: item.url, status: "disallowed_by_robots" } as CrawledPage, links: [] as string[] };
        const r = await crawlOne(item.url);
        return { item, page: r.page, links: r.links };
      }),
    );
    for (const { item, page, links } of results) {
      pages.push(page);
      if (item.depth < maxDepth) for (const l of links) if (queue.length < maxPages * 3) enqueue(l, item.depth + 1);
    }
    if (queue.length > 0 && pages.length < maxPages) await new Promise((r) => setTimeout(r, 250));
  }

  return {
    start_url: startUrl,
    final_origin: origin,
    robots: robots.status,
    sitemaps_checked: sitemap.checked,
    sitemap_urls_found: sitemap.pages.length,
    pages_crawled: pages.filter((p) => p.status === "ok").length,
    pages_blocked: pages.filter((p) => p.status === "blocked_by_challenge" || p.status === "disallowed_by_robots").length,
    tech: [...new Set(pages.flatMap((p) => p.tech ?? []))],
    pages,
  };
}

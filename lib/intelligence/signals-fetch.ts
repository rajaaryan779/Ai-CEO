// Network side of the Intelligence Bot's signal tools: fetch + parse only, no
// database. Arbitrary sites go through safeFetch (SSRF-safe, robots-aware where
// it crawls); fixed public APIs use fetch with a timeout and the crawler's
// User-Agent. Every host is throttled to about one request per second.
import { safeFetch, safeFetchBytes, isPublicHttpsUrl } from "./url-safety.ts";
import { parseRobotsTxt, isAllowedByRobots, type RobotsRules } from "./robots.ts";
import { USER_AGENT, detectChallengePage } from "./crawler.ts";
import { extractPage } from "./html-extract.ts";
import { looksLikeBlockPage } from "./research-text.ts";
import { expansionQueries, parseAutocomplete, buildKeywordUniverse } from "./keywords.ts";
import { extractPricing, findPricingLinks, looksLikePricingPath, parseWaybackCdx, pickEvenly, type PricePlan } from "./pricing.ts";
import { decodeSitemapBytes, parseSitemapEntries, MAX_SITEMAP_URLS, type SitemapEntry } from "./site-changes.ts";
import { parseGoogleNewsRss, parseGdeltArtlist, parseGdeltTimeline, type Article } from "./news.ts";
import { parseHnHits, parseRedditListing, redditTimeWindow, type CommunityPost } from "./community.ts";
import { findAtsBoards, findCareersLinks, atsApiUrl, parseAtsResponse, type AtsBoard, type Role } from "./hiring.ts";

const lastCall = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Waits until at least `gapMs` has passed since the last call to this host.
export async function throttle(host: string, gapMs = 1000): Promise<void> {
  const wait = (lastCall.get(host) ?? 0) + gapMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall.set(host, Date.now());
}

async function fetchPublic(url: string, init: RequestInit & { timeoutMs?: number; gapMs?: number } = {}): Promise<Response> {
  await throttle(new URL(url).host, init.gapMs ?? 1000);
  const headers = new Headers(init.headers);
  if (!headers.has("User-Agent")) headers.set("User-Agent", USER_AGENT);
  return fetch(url, { ...init, headers, signal: AbortSignal.timeout(init.timeoutMs ?? 15_000) });
}

async function fetchPublicJson(url: string, init: RequestInit & { timeoutMs?: number; gapMs?: number } = {}): Promise<unknown> {
  const res = await fetchPublic(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}: ${text.slice(0, 120)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`non-JSON reply from ${new URL(url).host}: ${text.slice(0, 120)}`);
  }
}

export function domainOf(input: string): string {
  const raw = input.trim().toLowerCase();
  if (!raw) return "";
  try {
    return new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function getHtml(url: string): Promise<{ url: string; status: number; html: string } | null> {
  if (!isPublicHttpsUrl(url)) return null;
  try {
    await throttle(new URL(url).host);
    const res = await safeFetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" }, timeoutMs: 15_000 });
    return { url: res.url, status: res.status, html: res.body };
  } catch {
    return null;
  }
}

const robotsCache = new Map<string, RobotsRules>();
async function robotsFor(origin: string): Promise<RobotsRules> {
  const cached = robotsCache.get(origin);
  if (cached) return cached;
  let rules: RobotsRules = { allow: [], disallow: [], sitemaps: [] };
  try {
    const res = await safeFetch(`${origin}/robots.txt`, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 8_000, maxBytes: 500 * 1024 });
    if (res.status >= 500) rules = { allow: [], disallow: ["/"], sitemaps: [] };
    else if (res.status < 400) rules = parseRobotsTxt(res.body, USER_AGENT);
  } catch {
    // unreachable robots.txt: proceed (same choice as the crawler)
  }
  robotsCache.set(origin, rules);
  return rules;
}

async function allowed(url: string): Promise<boolean> {
  const u = new URL(url);
  return isAllowedByRobots(u.pathname + u.search, await robotsFor(u.origin));
}

export type ReadablePage =
  | { ok: true; url: string; title: string; text: string; published: string }
  | { ok: false; url: string; reason: string };

/**
 * Read one public page for a chat answer: robots.txt respected, https and public hosts only
 * (safeFetch), challenge and "fake success" pages reported as not read. Never retried and
 * never routed around a block.
 */
export async function fetchReadablePage(url: string, timeoutMs = 8_000): Promise<ReadablePage> {
  if (!isPublicHttpsUrl(url)) return { ok: false, url, reason: "not a public https URL" };
  try {
    if (!(await allowed(url))) return { ok: false, url, reason: "robots.txt disallows it" };
    await throttle(new URL(url).host);
    const res = await safeFetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      timeoutMs,
      maxBytes: 2 * 1024 * 1024,
    });
    if (detectChallengePage(res.status, res.body, res.headers)) return { ok: false, url, reason: `blocked (HTTP ${res.status} challenge page)` };
    if (res.status >= 400) return { ok: false, url, reason: `HTTP ${res.status}` };
    const type = res.headers.get("content-type") ?? "";
    if (type && !/html|xml|text\/plain/i.test(type)) return { ok: false, url, reason: `not a web page (${type.split(";")[0]})` };
    const page = extractPage(res.url, res.body);
    const text = page.main_text;
    if (looksLikeBlockPage(page.title, text)) return { ok: false, url, reason: "blocked (login or bot-check page)" };
    if (text.length < 200) return { ok: false, url, reason: "page has almost no readable text (needs JavaScript or a login)" };
    const published =
      page.json_ld.map((j) => (j as Record<string, unknown>).datePublished ?? (j as Record<string, unknown>).dateModified).find((d) => typeof d === "string") ?? "";
    return { ok: true, url: res.url, title: page.title, text, published: String(published) };
  } catch (err) {
    return { ok: false, url, reason: err instanceof Error ? err.message.slice(0, 120) : "fetch failed" };
  }
}

// ---------- expand_keywords ----------

export type KeywordCollection = ReturnType<typeof buildKeywordUniverse> & {
  seed: string;
  calls: number;
  autocomplete_source: "searxng" | "duckduckgo" | "none";
  sources: Record<string, number>;
  errors: string[];
};

export async function collectKeywords(seed: string, opts: { max?: number; maxCalls?: number } = {}): Promise<KeywordCollection> {
  const maxCalls = Math.min(60, opts.maxCalls ?? 60);
  const errors: string[] = [];
  const bySource: Array<{ source: string; keywords: string[] }> = [];
  let calls = 0;
  const searx = (process.env.SEARXNG_URL?.trim() || "http://127.0.0.1:8888").replace(/\/+$/, "");
  let acSource: KeywordCollection["autocomplete_source"] = "searxng";

  let searxCalls = 0;
  const autocomplete = async (q: string): Promise<string[]> => {
    if (acSource === "searxng") {
      try {
        calls++;
        searxCalls++;
        const r = parseAutocomplete(await fetchPublicJson(`${searx}/autocompleter?q=${encodeURIComponent(q)}`, { timeoutMs: 8_000, headers: { Accept: "application/json" } }));
        // SearXNG answers [] when no autocomplete backend is configured, so an
        // empty first answer (for the bare seed) means: use DuckDuckGo directly.
        if (r.length || searxCalls > 1) return r;
        throw new Error("empty autocomplete (search.autocomplete may be unset)");
      } catch (err) {
        errors.push(`searxng autocomplete: ${err instanceof Error ? err.message : String(err)}; falling back to DuckDuckGo`);
        acSource = "duckduckgo";
      }
    }
    if (acSource !== "duckduckgo" || calls >= maxCalls) return [];
    try {
      calls++;
      return parseAutocomplete(await fetchPublicJson(`https://duckduckgo.com/ac/?type=list&kl=us-en&q=${encodeURIComponent(q)}`, { timeoutMs: 8_000 }));
    } catch (err) {
      errors.push(`duckduckgo autocomplete "${q}": ${err instanceof Error ? err.message : String(err)}`);
      return [];
    }
  };

  // SearXNG search suggestions for the seed (one call).
  try {
    calls++;
    const data = (await fetchPublicJson(`${searx}/search?format=json&q=${encodeURIComponent(seed)}`, { timeoutMs: 12_000 })) as { suggestions?: unknown[] };
    bySource.push({ source: "searxng_suggestions", keywords: (data.suggestions ?? []).filter((s): s is string => typeof s === "string") });
  } catch (err) {
    errors.push(`searxng suggestions: ${err instanceof Error ? err.message : String(err)}`);
  }

  const serperKey = process.env.SERPER_API_KEY?.trim();
  if (serperKey) {
    try {
      calls++;
      const d = (await fetchPublicJson("https://google.serper.dev/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-KEY": serperKey },
        body: JSON.stringify({ q: seed }),
      })) as { peopleAlsoAsk?: Array<{ question?: string }>; relatedSearches?: Array<{ query?: string }> };
      bySource.push({ source: "serper_people_also_ask", keywords: (d.peopleAlsoAsk ?? []).map((x) => String(x.question ?? "")) });
      bySource.push({ source: "serper_related", keywords: (d.relatedSearches ?? []).map((x) => String(x.query ?? "")) });
    } catch (err) {
      errors.push(`serper: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const ac: string[] = [];
  for (const q of expansionQueries(seed)) {
    if (calls >= maxCalls) break;
    ac.push(...(await autocomplete(q)));
  }
  bySource.unshift({ source: `autocomplete_${acSource}`, keywords: ac });
  if (!ac.length) acSource = "none";

  const universe = buildKeywordUniverse(seed, bySource, opts.max ?? 300);
  const sources: Record<string, number> = {};
  for (const s of bySource) sources[s.source] = s.keywords.length;
  return { ...universe, seed, calls, autocomplete_source: acSource, sources, errors };
}

// ---------- track_competitor_pricing ----------

export type PricingCollection = {
  domain: string;
  pricing_url: string | null;
  candidates_tried: string[];
  plans: PricePlan[];
  method: string;
  note: string | null;
  history: Array<{ date: string; url: string; plans: PricePlan[] }>;
  errors: string[];
};

export async function collectPricing(input: string, opts: { history?: boolean; maxSnapshots?: number } = {}): Promise<PricingCollection> {
  const domain = domainOf(input);
  if (!domain) throw new Error("track_competitor_pricing needs a url or domain");
  const errors: string[] = [];
  const tried: string[] = [];
  const given = /^https?:\/\//i.test(input.trim()) ? input.trim().replace(/^http:/i, "https:") : "";
  const candidates: string[] = [];
  if (given && looksLikePricingPath(new URL(given).pathname)) candidates.push(given);
  if (!candidates.length) {
    const home = await getHtml(given || `https://${domain}/`);
    if (home && home.status === 200) candidates.push(...findPricingLinks(home.html, home.url));
    else errors.push(`homepage unreachable (${home?.status ?? "network error"})`);
    candidates.push(`https://${domain}/pricing`, `https://www.${domain}/pricing`, `https://${domain}/plans`);
  }

  let pricingUrl: string | null = null;
  let plans: PricePlan[] = [];
  let method = "none";
  for (const c of [...new Set(candidates)].slice(0, 6)) {
    tried.push(c);
    if (!(await allowed(c).catch(() => true))) {
      errors.push(`${c}: disallowed by robots.txt`);
      continue;
    }
    const page = await getHtml(c);
    if (!page || page.status !== 200) continue;
    pricingUrl = page.url;
    const x = extractPricing(page.html);
    plans = x.plans;
    method = x.method;
    if (plans.length) break;
  }
  const note = !pricingUrl
    ? "no pricing page found (tried common paths and homepage links)"
    : !plans.length
      ? "no prices found in HTML: the page may render prices with JavaScript or show 'contact sales' only"
      : null;

  const history: PricingCollection["history"] = [];
  if (opts.history) {
    try {
      const path = pricingUrl ? new URL(pricingUrl).pathname.replace(/\/$/, "") || "/pricing" : "/pricing";
      const cdx = parseWaybackCdx(
        await fetchPublicJson(
          `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain + path)}&output=json&fl=timestamp,original,digest&filter=statuscode:200&collapse=digest&limit=-40`,
          { timeoutMs: 20_000 },
        ),
      );
      for (const cap of pickEvenly(cdx, Math.min(6, opts.maxSnapshots ?? 6))) {
        try {
          // archive.org rate-limits snapshot reads; stay well under it.
          const res = await fetchPublic(`https://web.archive.org/web/${cap.timestamp}id_/${cap.original}`, { timeoutMs: 20_000, gapMs: 5_000 });
          if (!res.ok) {
            errors.push(`wayback ${cap.timestamp}: HTTP ${res.status}`);
            continue;
          }
          const x = extractPricing(await res.text());
          history.push({ date: `${cap.timestamp.slice(0, 4)}-${cap.timestamp.slice(4, 6)}-${cap.timestamp.slice(6, 8)}`, url: cap.original, plans: x.plans });
        } catch (err) {
          errors.push(`wayback ${cap.timestamp}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      errors.push(`wayback cdx: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { domain, pricing_url: pricingUrl, candidates_tried: tried, plans, method, note, history, errors };
}

// ---------- sitemaps (detect_site_changes, content_gap_analysis) ----------

// failed: sitemap files that exist (listed in robots.txt or an index, or the one
// fallback path that worked) but could not be read, so `entries` is incomplete.
// Misses while probing the fallback paths are only in `errors`.
export type SitemapCollection = { domain: string; sitemaps_checked: string[]; entries: SitemapEntry[]; truncated: boolean; errors: string[]; failed: string[] };

export async function collectSitemap(domainInput: string, opts: { maxUrls?: number; maxFiles?: number } = {}): Promise<SitemapCollection> {
  const domain = domainOf(domainInput);
  if (!domain) throw new Error(`not a domain: ${domainInput}`);
  const maxUrls = Math.min(MAX_SITEMAP_URLS, opts.maxUrls ?? MAX_SITEMAP_URLS);
  const maxFiles = opts.maxFiles ?? 25;
  const errors: string[] = [];
  const failed: string[] = [];
  let origin = `https://${domain}`;
  const home = await getHtml(`${origin}/`);
  if (home) origin = new URL(home.url).origin;
  const robots = await robotsFor(origin);
  const fallback = ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml", "/sitemap-index.xml", "/sitemap.xml.gz"].map((p) => `${origin}${p}`);
  const queue = robots.sitemaps.length ? [...robots.sitemaps] : [...fallback];
  const checked: string[] = [];
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [];
  let usedFallback = !robots.sitemaps.length;
  while (queue.length && checked.length < maxFiles && entries.length < maxUrls) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    const fail = (msg: string) => {
      errors.push(msg);
      if (!(usedFallback && fallback.includes(sm))) failed.push(msg);
    };
    try {
      await throttle(new URL(sm).host, 500);
      const res = await safeFetchBytes(sm, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 20_000, maxBytes: 50 * 1024 * 1024 });
      checked.push(sm);
      if (res.status !== 200) {
        fail(`${sm}: HTTP ${res.status}`);
        continue;
      }
      const parsed = parseSitemapEntries(decodeSitemapBytes(res.bytes));
      queue.push(...parsed.sitemaps);
      entries.push(...parsed.entries.slice(0, maxUrls - entries.length));
      // One working fallback path is enough.
      if (usedFallback && (parsed.sitemaps.length || parsed.entries.length)) {
        for (let i = queue.length - 1; i >= 0; i--) if (fallback.includes(queue[i])) queue.splice(i, 1);
        usedFallback = false;
      }
    } catch (err) {
      fail(`${sm}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (queue.length && checked.length >= maxFiles) errors.push(`stopped after ${maxFiles} sitemap files (${queue.length} not read)`);
  return { domain, sitemaps_checked: checked, entries, truncated: entries.length >= maxUrls || queue.length > 0, errors, failed };
}

// ---------- monitor_news_and_mentions ----------

/** Google News RSS for the last `days` days, newest first. Throws on HTTP errors. */
export async function fetchGoogleNews(query: string, days: number, timeoutMs = 15_000): Promise<Article[]> {
  const res = await fetchPublic(
    `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&hl=en-US&gl=US&ceid=US:en`,
    { timeoutMs },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseGoogleNewsRss(await res.text()).sort((a, b) => (b.published_at || "").localeCompare(a.published_at || ""));
}

export type NewsCollection = { query: string; days: number; articles: Article[]; gdelt_timeline: Array<{ date: string; value: number }>; counts: Record<string, number>; errors: string[] };

export async function collectNews(query: string, days: number): Promise<NewsCollection> {
  const errors: string[] = [];
  const articles: Article[] = [];
  const counts: Record<string, number> = { google_news: 0, gdelt: 0 };
  try {
    const list = await fetchGoogleNews(query, days);
    counts.google_news = list.length;
    articles.push(...list);
  } catch (err) {
    errors.push(`google news: ${err instanceof Error ? err.message : String(err)}`);
  }
  const gq = encodeURIComponent(/\s/.test(query) ? `"${query}"` : query);
  let timeline: NewsCollection["gdelt_timeline"] = [];
  try {
    const list = parseGdeltArtlist(
      await fetchPublicJson(`https://api.gdeltproject.org/api/v2/doc/doc?query=${gq}&mode=artlist&format=json&maxrecords=100&timespan=${days}d`, { timeoutMs: 25_000, gapMs: 5_500 }),
    );
    counts.gdelt = list.length;
    articles.push(...list);
  } catch (err) {
    errors.push(`gdelt artlist: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    timeline = parseGdeltTimeline(
      await fetchPublicJson(`https://api.gdeltproject.org/api/v2/doc/doc?query=${gq}&mode=timelinevol&format=json&timespan=${days}d`, { timeoutMs: 25_000, gapMs: 5_500 }),
    );
  } catch (err) {
    errors.push(`gdelt timeline: ${err instanceof Error ? err.message : String(err)}`);
  }
  return { query, days, articles, gdelt_timeline: timeline, counts, errors };
}

// ---------- listen_community ----------

export type CommunityCollection = { query: string; days: number; posts: CommunityPost[]; reddit: "used" | "not_configured" | "failed"; errors: string[] };

export async function collectCommunity(query: string, days: number, opts: { hnPages?: number } = {}): Promise<CommunityCollection> {
  const errors: string[] = [];
  const posts: CommunityPost[] = [];
  const since = Math.floor(Date.now() / 1000) - days * 86_400;
  // Multi-word queries match as an exact phrase; unquoted, Algolia matches the
  // words anywhere in long comments and returns mostly noise.
  const hnQuery = /\s/.test(query) && !query.includes('"') ? `"${query}"` : query;
  for (let page = 0; page < (opts.hnPages ?? 2); page++) {
    try {
      const body = (await fetchPublicJson(
        `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(hnQuery)}&advancedSyntax=true&typoTolerance=false&tags=(story,comment)&numericFilters=created_at_i>${since}&hitsPerPage=100&page=${page}`,
      )) as { nbPages?: number };
      posts.push(...parseHnHits(body));
      if ((body.nbPages ?? 0) <= page + 1) break;
    } catch (err) {
      errors.push(`hacker news: ${err instanceof Error ? err.message : String(err)}`);
      break;
    }
  }

  let reddit: CommunityCollection["reddit"] = "not_configured";
  const id = process.env.REDDIT_CLIENT_ID?.trim();
  const secret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (id && secret) {
    try {
      const tok = (await fetchPublicJson("https://www.reddit.com/api/v1/access_token", {
        method: "POST",
        headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials",
      })) as { access_token?: string };
      if (!tok.access_token) throw new Error("no access_token in reply");
      const listing = await fetchPublicJson(
        `https://oauth.reddit.com/search?q=${encodeURIComponent(query)}&sort=new&t=${redditTimeWindow(days)}&limit=100&raw_json=1`,
        { headers: { Authorization: `Bearer ${tok.access_token}` } },
      );
      posts.push(...parseRedditListing(listing).filter((p) => Date.parse(p.created_at) / 1000 >= since));
      reddit = "used";
    } catch (err) {
      reddit = "failed";
      errors.push(`reddit: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const seen = new Set<string>();
  const unique = posts.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  unique.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { query, days, posts: unique, reddit, errors };
}

// ---------- hiring_signals ----------

export type HiringCollection = {
  domain: string;
  boards: Array<AtsBoard & { found_on: string; roles: number }>;
  roles: Role[];
  pages_checked: string[];
  errors: string[];
};

export async function collectHiring(input: string, opts: { board?: AtsBoard } = {}): Promise<HiringCollection> {
  const domain = domainOf(input);
  if (!domain && !opts.board) throw new Error("hiring_signals needs a url, a domain, or {ats, token}");
  const errors: string[] = [];
  const pages: string[] = [];
  const found: Array<AtsBoard & { found_on: string }> = [];
  if (opts.board) found.push({ ...opts.board, found_on: "given" });

  if (!found.length) {
    const start = /^https?:\/\//i.test(input.trim()) ? input.trim().replace(/^http:/i, "https:") : `https://${domain}/`;
    const queue = [start];
    const visited = new Set<string>();
    while (queue.length && pages.length < 4 && !found.length) {
      const url = queue.shift()!;
      if (visited.has(url)) continue;
      visited.add(url);
      if (!(await allowed(url).catch(() => true))) {
        errors.push(`${url}: disallowed by robots.txt`);
        continue;
      }
      const page = await getHtml(url);
      pages.push(url);
      if (!page || page.status !== 200) continue;
      for (const b of findAtsBoards(page.html)) found.push({ ...b, found_on: page.url });
      if (!found.length) {
        queue.push(...findCareersLinks(page.html, page.url));
        if (url === start) queue.push(`https://${domain}/careers`, `https://${domain}/jobs`);
      }
    }
  }

  const boards: HiringCollection["boards"] = [];
  const roles: Role[] = [];
  for (const b of found.slice(0, 3)) {
    try {
      const list = parseAtsResponse(b.ats, await fetchPublicJson(atsApiUrl(b), { timeoutMs: 25_000 }));
      boards.push({ ...b, roles: list.length });
      roles.push(...list);
    } catch (err) {
      errors.push(`${b.ats}/${b.token}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { domain, boards, roles, pages_checked: pages, errors };
}

// Compliant public website crawler (SSRF-safe, robots.txt-aware, sitemap + BFS link extraction).
// Never attempts to bypass anti-bot challenges or CAPTCHAs; reports `blocked_by_challenge` cleanly.

function isPublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".local")) return false;
    if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

export type CrawledPage = {
  url: string;
  status: "ok" | "blocked_by_challenge" | "disallowed_by_robots" | "error";
  http_status?: number;
  title?: string;
  meta_description?: string;
  og?: { title?: string; description?: string; type?: string };
  json_ld?: Array<Record<string, unknown>>;
  headings?: string[];
  text_excerpt?: string;
  word_count?: number;
  error?: string;
};

export type CrawlSummary = {
  start_url: string;
  sitemap_urls_found: number;
  pages_crawled: number;
  pages_blocked: number;
  pages: CrawledPage[];
};

const USER_AGENT = "AiCEO-IntelligenceBot/1.0 (+https://oyelabs.com)";
const FETCH_TIMEOUT_MS = 10_000;

export function detectChallengePage(status: number, html: string, headers?: Headers): boolean {
  if (headers?.get("cf-mitigated") === "challenge") return true;
  if (status === 403 || status === 429 || status === 503) {
    if (/just a moment|cf-browser-verification|turnstile|recaptcha|hcaptcha|verify you are human|access denied/i.test(html)) {
      return true;
    }
  }
  return false;
}

export function parseRobotsDisallow(robotsTxt: string): string[] {
  const disallowed: string[] = [];
  let inStar = false;
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const lower = line.toLowerCase();
    if (lower.startsWith("user-agent:")) {
      const ua = line.slice("user-agent:".length).trim();
      inStar = ua === "*";
    } else if (inStar && lower.startsWith("disallow:")) {
      const path = line.slice("disallow:".length).trim();
      if (path) disallowed.push(path);
    }
  }
  return disallowed;
}

export function robotsTxtAllows(pathname: string, disallowedPrefixes: string[]): boolean {
  for (const prefix of disallowedPrefixes) {
    if (prefix === "/") return false;
    if (pathname.startsWith(prefix)) return false;
  }
  return true;
}

export function parseSitemapUrls(xml: string, origin: string, limit = 10): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const locRe = /<loc>([\s\S]*?)<\/loc>/gi;
  let m: RegExpExecArray | null;
  while ((m = locRe.exec(xml)) !== null) {
    const raw = m[1].trim();
    try {
      const u = new URL(raw);
      if (u.origin === origin && !/\.(xml|gz|png|jpg|jpeg|webp|pdf)$/i.test(u.pathname)) {
        const norm = u.toString();
        if (!seen.has(norm)) {
          seen.add(norm);
          urls.push(norm);
        }
      }
    } catch {
      // ignore invalid loc
    }
  }
  // Prioritize high-signal marketing/product pages first
  urls.sort((a, b) => {
    const hi = (u: string) => (/\/(pricing|features|product|solutions|about|docs|blog)\b/i.test(u) ? 0 : 1);
    return hi(a) - hi(b);
  });
  return urls.slice(0, limit);
}

export function extractPageSummary(url: string, html: string): {
  title: string;
  meta_description: string;
  og: { title?: string; description?: string; type?: string };
  json_ld: Array<Record<string, unknown>>;
  headings: string[];
  text_excerpt: string;
  word_count: number;
  links: string[];
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim();

  const metaMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i) ??
    html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["'][^>]*>/i);
  const meta_description = (metaMatch?.[1] ?? "").replace(/\s+/g, " ").trim();

  const readMetaProp = (prop: string) => {
    const re1 = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([\\s\\S]*?)["'][^>]*>`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([\\s\\S]*?)["'][^>]+property=["']${prop}["'][^>]*>`, "i");
    return (html.match(re1)?.[1] ?? html.match(re2)?.[1] ?? "").replace(/\s+/g, " ").trim() || undefined;
  };
  const og = {
    title: readMetaProp("og:title"),
    description: readMetaProp("og:description"),
    type: readMetaProp("og:type"),
  };

  const json_ld: Array<Record<string, unknown>> = [];
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldm: RegExpExecArray | null;
  while ((ldm = ldRe.exec(html)) !== null && json_ld.length < 5) {
    try {
      const parsed = JSON.parse(ldm[1].trim()) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object" && json_ld.length < 5) json_ld.push(item as Record<string, unknown>);
        }
      } else if (parsed && typeof parsed === "object") {
        json_ld.push(parsed as Record<string, unknown>);
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  const headings: string[] = [];
  const headingRe = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRe.exec(html)) !== null && headings.length < 15) {
    const clean = hm[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (clean) headings.push(clean);
  }

  const origin = new URL(url).origin;
  const links: string[] = [];
  const seenLinks = new Set<string>();
  const linkRe = /<a[^>]+href=["']([^"'#]+)["']/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(html)) !== null && links.length < 30) {
    try {
      const resolved = new URL(lm[1].trim(), url);
      if (resolved.origin === origin && (resolved.protocol === "https:" || resolved.protocol === "http:")) {
        resolved.hash = "";
        const norm = resolved.toString();
        if (!seenLinks.has(norm) && !/\.(png|jpg|jpeg|gif|webp|svg|pdf|zip|css|js)$/i.test(resolved.pathname)) {
          seenLinks.add(norm);
          links.push(norm);
        }
      }
    } catch {
      // ignore invalid href
    }
  }

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const words = stripped ? stripped.split(" ") : [];
  return {
    title,
    meta_description,
    og,
    json_ld,
    headings,
    text_excerpt: stripped.slice(0, 4000),
    word_count: words.length,
    links,
  };
}

export async function crawlWebsite(opts: {
  url: string;
  maxPages?: number;
  maxDepth?: number;
}): Promise<CrawlSummary> {
  const startUrl = opts.url.trim();
  if (!isPublicHttpsUrl(startUrl)) {
    throw new Error("crawlWebsite requires a valid public https:// URL");
  }

  const maxPages = Math.min(15, Math.max(1, opts.maxPages ?? 6));
  const maxDepth = Math.min(3, Math.max(0, opts.maxDepth ?? 2));
  const origin = new URL(startUrl).origin;

  // 1. Check robots.txt
  let disallowed: string[] = [];
  try {
    const robotsRes = await fetch(`${origin}/robots.txt`, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5_000),
    });
    if (robotsRes.ok) {
      disallowed = parseRobotsDisallow(await robotsRes.text());
    }
  } catch {
    // ignore missing robots.txt
  }

  const queue: Array<{ url: string; depth: number }> = [{ url: startUrl, depth: 0 }];
  const visited = new Set<string>([startUrl]);
  const pages: CrawledPage[] = [];

  // 2. Seed high-signal URLs from sitemap.xml (if present)
  let sitemapUrlsFound = 0;
  try {
    const smRes = await fetch(`${origin}/sitemap.xml`, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5_000),
    });
    if (smRes.ok) {
      const smUrls = parseSitemapUrls(await smRes.text(), origin, maxPages);
      sitemapUrlsFound = smUrls.length;
      for (const u of smUrls) {
        if (!visited.has(u) && queue.length < maxPages) {
          visited.add(u);
          queue.push({ url: u, depth: 1 });
        }
      }
    }
  } catch {
    // ignore missing sitemap.xml
  }

  while (queue.length > 0 && pages.length < maxPages) {
    const current = queue.shift()!;
    const pathname = new URL(current.url).pathname;

    if (!robotsTxtAllows(pathname, disallowed)) {
      pages.push({ url: current.url, status: "disallowed_by_robots" });
      continue;
    }

    try {
      const res = await fetch(current.url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const html = await res.text();

      if (detectChallengePage(res.status, html, res.headers)) {
        pages.push({
          url: current.url,
          status: "blocked_by_challenge",
          http_status: res.status,
          error: "Target site returned an anti-bot/human-verification challenge.",
        });
        continue;
      }

      if (!res.ok) {
        pages.push({ url: current.url, status: "error", http_status: res.status, error: `HTTP ${res.status}` });
        continue;
      }

      const extracted = extractPageSummary(current.url, html);
      pages.push({
        url: current.url,
        status: "ok",
        http_status: res.status,
        title: extracted.title,
        meta_description: extracted.meta_description,
        og: extracted.og,
        json_ld: extracted.json_ld,
        headings: extracted.headings,
        text_excerpt: extracted.text_excerpt,
        word_count: extracted.word_count,
      });

      if (current.depth < maxDepth) {
        for (const link of extracted.links) {
          if (!visited.has(link) && queue.length + pages.length < maxPages * 2) {
            visited.add(link);
            queue.push({ url: link, depth: current.depth + 1 });
          }
        }
      }
      if (queue.length > 0 && pages.length < maxPages) {
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (err) {
      pages.push({
        url: current.url,
        status: "error",
        error: err instanceof Error ? err.message : "Fetch error",
      });
    }
  }

  return {
    start_url: startUrl,
    sitemap_urls_found: sitemapUrlsFound,
    pages_crawled: pages.filter((p) => p.status === "ok").length,
    pages_blocked: pages.filter((p) => p.status === "blocked_by_challenge" || p.status === "disallowed_by_robots").length,
    pages,
  };
}

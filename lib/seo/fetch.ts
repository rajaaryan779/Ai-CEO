// Polite page reading for the SEO bot: https and public hosts only, robots.txt
// respected, about one request per second per site, challenge pages reported.
import { USER_AGENT, detectChallengePage } from "../intelligence/crawler.ts";
import { isAllowedByRobots, parseRobotsTxt } from "../intelligence/robots.ts";
import { collectSitemap, throttle } from "../intelligence/signals-fetch.ts";
import { safeFetch } from "../intelligence/url-safety.ts";
import { pageKey, parsePage, type PageFacts } from "./page.ts";
import { pickPages } from "./research.ts";

export async function fetchText(url: string): Promise<{ status: number; type: string; body: string } | null> {
  try {
    const r = await safeFetch(url, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 12_000, maxBytes: 1024 * 1024 });
    return { status: r.status, type: r.headers.get("content-type") ?? "", body: r.body };
  } catch {
    return null;
  }
}

const robotsCache = new Map<string, { at: number; text: string }>();
export async function robotsText(origin: string): Promise<string> {
  const hit = robotsCache.get(origin);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.text;
  const r = await fetchText(`${origin}/robots.txt`);
  const text = r && r.status === 200 && !/text\/html/i.test(r.type) ? r.body : "";
  robotsCache.set(origin, { at: Date.now(), text });
  return text;
}

export async function readPage(url: string): Promise<PageFacts> {
  const u = new URL(url);
  if (!isAllowedByRobots(u.pathname + u.search, parseRobotsTxt(await robotsText(u.origin), USER_AGENT))) throw new Error("robots.txt does not allow reading it");
  await throttle(u.host, 700);
  const r = await safeFetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" }, timeoutMs: 20_000 });
  if (detectChallengePage(r.status, r.body, r.headers)) throw new Error("the site answered with an anti-bot check");
  if (r.status < 400 && !/html/i.test(r.headers.get("content-type") ?? "html")) throw new Error("not an HTML page");
  return parsePage(r.url, r.body, { status: r.status, xRobots: r.headers.get("x-robots-tag") ?? "", redirectedFrom: r.redirects[0] ?? null });
}

export async function readPages(urls: string[]): Promise<{ pages: PageFacts[]; errors: string[] }> {
  const pages: PageFacts[] = [];
  const errors: string[] = [];
  const queue = [...new Map(urls.map((u) => [pageKey(u), u])).values()];
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (queue.length) {
        const url = queue.shift()!;
        try {
          pages.push(await readPage(url));
        } catch (err) {
          errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }),
  );
  return { pages, errors };
}

export async function sitePages(host: string, limit: number): Promise<{ home: string; urls: string[]; picked: string[]; sitemaps: string[]; warnings: string[] }> {
  const s = await collectSitemap(host, { maxUrls: 5000 });
  const urls = [...new Set(s.entries.map((e) => e.loc))];
  let home = `https://${host}/`;
  try {
    if (urls[0]) home = `${new URL(urls[0]).origin}/`;
  } catch {
    // keep the default
  }
  const picked = pickPages(home, urls, limit);
  const warnings = urls.length && (s.failed.length || s.truncated) ? [`the sitemap was read only partly (${urls.length} addresses${s.failed.length ? `, ${s.failed.length} file(s) unreadable` : ""}), so some pages are missing here`] : [];
  return { home, urls, picked, sitemaps: s.sitemaps_checked, warnings };
}

// Live research for an Intelligence Bot chat message, done before the model answers.
//
// 1. Web search (lib/intelligence/web-search.ts) and, for questions about something
//    current, a dated Google News search, in parallel.
// 2. Search, then read: the top results' pages are fetched (robots.txt respected) and their
//    main text kept, cut head+tail, so the model answers from page text and not only from
//    cached snippets. Login-walled social sites are not fetched: they show a login page.
// 3. Everything is labelled with where it came from and its date, so the model can say how
//    current an answer is.
// The whole step has a time budget; whatever is ready by then is used.

import { webSearch, type WebSearchResult } from "./web-search.ts";
import { fetchGoogleNews, fetchReadablePage, type ReadablePage } from "./signals-fetch.ts";
import { isLoginWalled, shortDate, truncateHeadTail, wantsRecency } from "./research-text.ts";
import type { Article } from "./news.ts";

const PAGES_TO_READ = 2;
const PAGE_CHARS = 2_500;
const NEWS_DAYS = 7;

export type ChatResearch = {
  context: string;
  provider: string;
  results: number;
  news: number;
  pagesRead: number;
};

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

function searchBlock(provider: string, results: WebSearchResult[], today: string): string {
  const lines = results.map((r) => {
    const date = shortDate(r.published);
    const wall = isLoginWalled(r.url) ? " [login-walled site: snippet is a cached copy, may be a pinned or older post]" : "";
    return `- ${r.title} (${r.url})${date ? ` [published ${date}]` : " [no date]"}${wall}: ${r.snippet}`;
  });
  return `[LIVE WEB SEARCH (${provider}) — run just now (${today}) for the founder's message; answer from these results and cite the URLs]\n${lines.join("\n")}`;
}

function newsBlock(articles: Article[]): string {
  const lines = articles.map((a) => `- ${shortDate(a.published_at) || "undated"} · ${a.source || "news"}: ${a.title} (${a.url})`);
  return `[RECENT NEWS (Google News, last ${NEWS_DAYS} days, newest first) — dated, use these for "latest" questions]\n${lines.join("\n")}`;
}

function pageBlock(p: ReadablePage): string {
  if (!p.ok) return `[PAGE NOT READ: ${p.url}] ${p.reason}`;
  const cut = truncateHeadTail(p.text, PAGE_CHARS);
  const date = shortDate(p.published);
  return `[PAGE READ JUST NOW: ${p.url}]${date ? ` (page date ${date})` : ""}${cut.truncated ? " (long page, middle omitted)" : ""}\nTitle: ${p.title}\n${cut.text}`;
}

export async function researchForChat(
  message: string,
  opts: { skipUrls?: string[]; budgetMs?: number } = {},
): Promise<ChatResearch> {
  const started = Date.now();
  const budget = opts.budgetMs ?? 14_000;
  const query = message.replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim().slice(0, 220);
  const today = new Date().toISOString().slice(0, 10);
  const empty = { results: [], provider: "none", errors: [] as string[], cost_usd: 0 };

  const [search, news] = await Promise.all([
    withTimeout(webSearch({ query, maxResults: 6 }), Math.min(10_000, budget), empty),
    wantsRecency(query)
      ? withTimeout(fetchGoogleNews(query, NEWS_DAYS, 8_000), 8_000, [] as Article[])
      : Promise.resolve([] as Article[]),
  ]);

  const skip = new Set((opts.skipUrls ?? []).map((u) => u.replace(/\/+$/, "")));
  const toRead = search.results
    .map((r) => r.url)
    .filter((u) => !isLoginWalled(u) && !skip.has(u.replace(/\/+$/, "")))
    .filter((u, i, all) => all.indexOf(u) === i)
    .slice(0, PAGES_TO_READ);
  const remaining = Math.max(2_000, budget - (Date.now() - started));
  const pages = await Promise.all(
    toRead.map((u) => withTimeout(fetchReadablePage(u, Math.min(8_000, remaining)), remaining, { ok: false, url: u, reason: "timed out" } as ReadablePage)),
  );

  const blocks: string[] = [];
  if (search.results.length > 0) blocks.push(searchBlock(search.provider, search.results, today));
  if (news.length > 0) blocks.push(newsBlock(news.slice(0, 6)));
  for (const p of pages) blocks.push(pageBlock(p));
  if (blocks.length === 0) {
    blocks.push(
      `[LIVE WEB SEARCH — already run just now (${today}) for the founder's message, but it returned no results${
        search.errors.length ? ` (${search.errors.slice(0, 2).join("; ")})` : ""
      }. Say so; do not invent an answer.]`,
    );
  }

  return {
    context: blocks.join("\n\n"),
    provider: search.provider,
    results: search.results.length,
    news: news.length,
    pagesRead: pages.filter((p) => p.ok).length,
  };
}

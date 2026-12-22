// Multi-engine web search for the Intelligence Bot.
// Provider chain: OpenSERP -> SearXNG -> Serper -> Brave API -> Tavily -> keyless HTML engines
// (DuckDuckGo HTML -> Mojeek -> Brave, endpoints and selectors from deedy5/ddgs, MIT)
// -> Claude Code CLI's built-in WebSearch (works on the dev's Claude login, no key)
// -> DuckDuckGo Instant Answer + Wikipedia as the last resort.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseHTML } from "linkedom";
import { claudeBinary } from "../agents/claude-cli.ts";
import { cacheKeyFor } from "./research-text.ts";
import { searxngReady } from "./searxng-autostart.ts";

const execFileAsync = promisify(execFile);

export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
  engine: string;
  /** ISO date the engine says the page was published, when it gives one. */
  published?: string;
};

export type WebSearchResponse = {
  results: WebSearchResult[];
  provider: string;
  errors: string[];
  // Model spend when the claude_cli provider answered (it runs a real LLM call).
  cost_usd: number;
};

const engineCooldownUntil = new Map<string, number>();
const COOLDOWN_MS = 15 * 60_000;
const isBlockError = (msg: string) => /HTTP (429|503)\b|captcha|unresponsive/i.test(msg);

export function dedupeSearchResults(results: WebSearchResult[]): WebSearchResult[] {
  const seen = new Set<string>();
  const out: WebSearchResult[] = [];
  for (const r of results) {
    if (!r.url) continue;
    let key = r.url.trim().toLowerCase();
    try {
      const u = new URL(r.url);
      key = u.hostname.replace(/^www\./, "").toLowerCase() + u.pathname.replace(/\/+$/, "").toLowerCase();
    } catch {
      // keep raw
    }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
  return res.json();
}

async function searchOpenSerp(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const baseUrl = process.env.OPENSERP_BASE_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) return [];
  const engines = (process.env.SEARCH_ENGINE_CHAIN || "duckduckgo,google").split(",").map((s) => s.trim()).filter(Boolean);
  for (const eng of engines) {
    const until = engineCooldownUntil.get(`openserp:${eng}`) ?? 0;
    if (Date.now() < until) continue;
    try {
      const u = new URL(`${baseUrl}/${eng}/search`);
      u.searchParams.set("text", query);
      u.searchParams.set("limit", String(limit));
      const data = (await fetchJsonWithTimeout(u.toString(), {}, 15_000)) as {
        results?: Array<{ title?: string; url?: string; snippet?: string }>;
      };
      const rows = (data.results ?? []).map((x) => ({
        title: String(x.title ?? ""),
        url: String(x.url ?? ""),
        snippet: String(x.snippet ?? ""),
        engine: `openserp:${eng}`,
      }));
      if (rows.length > 0) return rows;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`openserp:${eng}: ${msg}`);
      if (isBlockError(msg)) engineCooldownUntil.set(`openserp:${eng}`, Date.now() + COOLDOWN_MS);
    }
  }
  return [];
}

async function searchSearXng(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const baseUrl = process.env.SEARXNG_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) return [];
  try {
    const u = new URL(`${baseUrl}/search`);
    u.searchParams.set("q", query);
    u.searchParams.set("format", "json");
    const ask = async () => (await fetchJsonWithTimeout(u.toString(), {}, 10_000)) as {
      results?: Array<{ title?: string; url?: string; content?: string; engine?: string; publishedDate?: string | null }>;
    };
    // "fetch failed" means nothing is listening: start the local search, then ask again.
    const data = await ask().catch(async (err) => {
      if (!(err instanceof TypeError) || !(await searxngReady())) throw err;
      return ask();
    });
    return (data.results ?? []).slice(0, limit).map((x) => ({
      title: String(x.title ?? ""),
      url: String(x.url ?? ""),
      snippet: String(x.content ?? ""),
      engine: `searxng:${x.engine ?? "meta"}`,
      ...(x.publishedDate && !Number.isNaN(Date.parse(x.publishedDate))
        ? { published: new Date(x.publishedDate).toISOString() }
        : {}),
    }));
  } catch (err) {
    errors.push(`searxng: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

async function searchSerper(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const key = process.env.SERPER_API_KEY?.trim();
  if (!key) return [];
  const plain = query.replace(/\b(site|intitle|inurl):[^\s]+/gi, "").replace(/["()]/g, " ").replace(/\s+/g, " ").trim();
  for (const q of [query, plain].filter((v, i, a) => v && a.indexOf(v) === i)) {
    try {
      const data = (await fetchJsonWithTimeout(
        "https://google.serper.dev/search",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-API-KEY": key },
          body: JSON.stringify({ q, num: limit }),
        },
        12_000,
      )) as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
      const rows = (data.organic ?? []).map((r) => ({
        title: String(r.title ?? ""),
        url: String(r.link ?? ""),
        snippet: String(r.snippet ?? ""),
        engine: "serper",
      }));
      if (rows.length > 0) return rows;
    } catch (err) {
      errors.push(`serper: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return [];
}

async function searchTavily(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key) return [];
  try {
    const data = (await fetchJsonWithTimeout(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: key, query, max_results: limit, search_depth: "basic" }),
      },
      12_000,
    )) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    return (data.results ?? []).map((r) => ({
      title: String(r.title ?? ""),
      url: String(r.url ?? ""),
      snippet: String(r.content ?? ""),
      engine: "tavily",
    }));
  } catch (err) {
    errors.push(`tavily: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

async function searchBraveApi(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY?.trim();
  if (!key) return [];
  try {
    const u = new URL("https://api.search.brave.com/res/v1/web/search");
    u.searchParams.set("q", query);
    u.searchParams.set("count", String(Math.min(20, limit)));
    const data = (await fetchJsonWithTimeout(u.toString(), { headers: { Accept: "application/json", "X-Subscription-Token": key } }, 12_000)) as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
    };
    return (data.web?.results ?? []).map((r) => ({
      title: String(r.title ?? ""),
      url: String(r.url ?? ""),
      snippet: String(r.description ?? "").replace(/<[^>]+>/g, ""),
      engine: "brave_api",
    }));
  } catch (err) {
    errors.push(`brave_api: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

// ---------- Keyless HTML engines (ported from deedy5/ddgs, MIT) ----------

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

// DuckDuckGo wraps some result links as //duckduckgo.com/l/?uddg=<target>.
export function unwrapDuckDuckGoUrl(href: string): string {
  try {
    const u = new URL(href, "https://duckduckgo.com");
    if (u.hostname.endsWith("duckduckgo.com") && u.pathname.startsWith("/l/")) return u.searchParams.get("uddg") ?? "";
    return u.toString();
  } catch {
    return "";
  }
}

export function parseDuckDuckGoHtml(html: string): WebSearchResult[] {
  const { document } = parseHTML(html);
  const out: WebSearchResult[] = [];
  for (const node of document.querySelectorAll(".result, .web-result")) {
    if (/result--ad/.test(node.getAttribute("class") ?? "")) continue;
    const a = node.querySelector("a.result__a") ?? node.querySelector("h2 a");
    const url = unwrapDuckDuckGoUrl(a?.getAttribute("href") ?? "");
    if (!url || url.startsWith("https://duckduckgo.com/y.js")) continue;
    out.push({ title: clean(a?.textContent), url, snippet: clean(node.querySelector(".result__snippet")?.textContent), engine: "duckduckgo_html" });
  }
  return out;
}

export function parseMojeekHtml(html: string): WebSearchResult[] {
  const { document } = parseHTML(html);
  return [...document.querySelectorAll("ul.results-standard > li, ul[class*='results'] > li")]
    .map((li) => {
      const a = li.querySelector("h2 a") ?? li.querySelector("a.title");
      return { title: clean(a?.textContent), url: a?.getAttribute("href") ?? "", snippet: clean(li.querySelector("p.s")?.textContent), engine: "mojeek" };
    })
    .filter((r) => /^https?:\/\//.test(r.url));
}

export function parseBraveHtml(html: string): WebSearchResult[] {
  const { document } = parseHTML(html);
  return [...document.querySelectorAll("div[data-type='web']")]
    .map((div) => {
      const a = [...div.querySelectorAll("a[href^='http']")].find((x) => !/brave\.com/.test(x.getAttribute("href") ?? ""));
      const title = div.querySelector(".title, [class*='title']");
      const snippet = div.querySelector(".snippet-description, [class*='snippet'] [class*='content'], [class*='description']");
      return { title: clean(title?.textContent || a?.textContent), url: a?.getAttribute("href") ?? "", snippet: clean(snippet?.textContent), engine: "brave_html" };
    })
    .filter((r) => r.url && r.title);
}

async function keylessEngine(
  name: string,
  request: () => Promise<Response>,
  parse: (html: string) => WebSearchResult[],
  limit: number,
  errors: string[],
): Promise<WebSearchResult[]> {
  if (Date.now() < (engineCooldownUntil.get(name) ?? 0)) return [];
  try {
    const res = await request();
    const html = await res.text();
    // 202 is DuckDuckGo's "anomaly" response; treat challenges as rate limits.
    if (res.status !== 200 || /anomaly-modal|challenge-form|captcha/i.test(html.slice(0, 20_000))) {
      engineCooldownUntil.set(name, Date.now() + COOLDOWN_MS);
      errors.push(`${name}: blocked or rate limited (HTTP ${res.status})`);
      return [];
    }
    return parse(html).slice(0, limit);
  } catch (err) {
    errors.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    return [];
  }
}

async function searchKeylessHtml(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  if (process.env.DISABLE_KEYLESS_SEARCH === "1") return [];
  const headers = { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9", Accept: "text/html" };
  const engines: Array<[string, () => Promise<Response>, (html: string) => WebSearchResult[]]> = [
    [
      "duckduckgo_html",
      () =>
        fetch("https://html.duckduckgo.com/html/", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded", Referer: "https://duckduckgo.com/" },
          body: new URLSearchParams({ q: query, b: "", kl: "us-en" }).toString(),
          signal: AbortSignal.timeout(10_000),
        }),
      parseDuckDuckGoHtml,
    ],
    [
      "mojeek",
      () => fetch(`https://www.mojeek.com/search?q=${encodeURIComponent(query)}`, { headers, signal: AbortSignal.timeout(10_000) }),
      parseMojeekHtml,
    ],
    [
      "brave_html",
      () => fetch(`https://search.brave.com/search?q=${encodeURIComponent(query)}&source=web`, { headers, signal: AbortSignal.timeout(10_000) }),
      parseBraveHtml,
    ],
  ];
  for (const [name, request, parse] of engines) {
    const rows = await keylessEngine(name, request, parse, limit, errors);
    if (rows.length > 0) return rows;
  }
  return [];
}

// Parses the JSON array the CLI was asked for, tolerating code fences or prose around it.
export function parseCliSearchJson(text: string): WebSearchResult[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const rows = JSON.parse(text.slice(start, end + 1)) as Array<{ title?: unknown; url?: unknown; snippet?: unknown }>;
    return rows
      .map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? ""), snippet: String(r.snippet ?? ""), engine: "claude_cli" }))
      .filter((r) => /^https?:\/\//.test(r.url));
  } catch {
    return [];
  }
}

async function searchClaudeCli(query: string, limit: number, errors: string[], cost: { usd: number }): Promise<WebSearchResult[]> {
  if (process.env.SEARCH_CLAUDE_CLI === "0") return [];
  const prompt = [
    `Use the WebSearch tool once to search the web for this query: ${JSON.stringify(query)}`,
    `Return ONLY a JSON array (no prose, no code fences) of up to ${limit} organic results exactly as the search returned them,`,
    `each {"title": string, "url": string, "snippet": string}. Never invent or alter URLs; omit a result rather than guess.`,
  ].join("\n");
  try {
    const { stdout } = await execFileAsync(claudeBinary(), ["-p", prompt, "--output-format", "json", "--allowedTools", "WebSearch"], {
      maxBuffer: 5 * 1024 * 1024,
      timeout: 120_000,
    });
    const cli = JSON.parse(stdout) as { result?: string; is_error?: boolean; total_cost_usd?: number };
    cost.usd += Number(cli.total_cost_usd ?? 0);
    if (cli.is_error) throw new Error(String(cli.result).slice(0, 160));
    return parseCliSearchJson(String(cli.result ?? "")).slice(0, limit);
  } catch (err) {
    // A failed run still prints its JSON verdict on stdout (e.g. an expired login).
    const out = (err as { stdout?: string }).stdout ?? "";
    let reason = err instanceof Error ? err.message.split("\n")[0].slice(0, 160) : String(err);
    try {
      reason = String((JSON.parse(out) as { result?: unknown }).result ?? reason).slice(0, 160);
    } catch {
      // keep the process error
    }
    errors.push(`claude_cli: ${reason}`);
    return [];
  }
}

async function searchPublicFallback(query: string, limit: number, errors: string[]): Promise<WebSearchResult[]> {
  const out: WebSearchResult[] = [];
  // 1. DuckDuckGo Instant Answer API (free, no key)
  try {
    const ddg = (await fetchJsonWithTimeout(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { headers: { "User-Agent": "AiCEO-IntelligenceBot/1.0" } },
      8_000,
    )) as {
      AbstractText?: string;
      AbstractURL?: string;
      Heading?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    if (ddg.AbstractURL && ddg.AbstractText) {
      out.push({
        title: ddg.Heading || query,
        url: ddg.AbstractURL,
        snippet: ddg.AbstractText,
        engine: "duckduckgo_ia",
      });
    }
    for (const topic of ddg.RelatedTopics ?? []) {
      if (topic.FirstURL && topic.Text) {
        out.push({ title: topic.Text.slice(0, 80), url: topic.FirstURL, snippet: topic.Text, engine: "duckduckgo_ia" });
      }
      if (out.length >= limit) break;
    }
  } catch (err) {
    errors.push(`ddg_ia: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Wikipedia OpenSearch API (free, no key)
  if (out.length < limit) {
    try {
      const wiki = (await fetchJsonWithTimeout(
        `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=${Math.min(5, limit)}&namespace=0&format=json`,
        { headers: { "User-Agent": "AiCEO-IntelligenceBot/1.0" } },
        8_000,
      )) as [string, string[], string[], string[]];
      const titles = wiki[1] ?? [];
      const descs = wiki[2] ?? [];
      const urls = wiki[3] ?? [];
      for (let i = 0; i < urls.length; i++) {
        out.push({
          title: titles[i] ?? query,
          url: urls[i],
          snippet: descs[i] || `Wikipedia article on ${titles[i] ?? query}`,
          engine: "wikipedia",
        });
      }
    } catch (err) {
      errors.push(`wikipedia: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return out.slice(0, limit);
}

// allowLlmSearch: let the Claude CLI's WebSearch answer when no keyed or keyless
// engine did. It is a real paid model call (cost_usd), and slow, so only
// callers that log the cost turn it on; interactive chat leaves it off.
// Successful searches are reused for 20 minutes, and identical searches running at the
// same time share one request (Hermes web_result_cache). Empty results are not cached,
// so a later call can still find something.
const SEARCH_CACHE_MS = 20 * 60_000;
const searchCache = new Map<string, { at: number; value: WebSearchResponse }>();
const searchInFlight = new Map<string, Promise<WebSearchResponse>>();

export async function webSearch(opts: { query: string; maxResults?: number; allowLlmSearch?: boolean }): Promise<WebSearchResponse> {
  const limit = Math.min(20, Math.max(1, opts.maxResults ?? 8));
  const key = `${opts.allowLlmSearch ? "llm" : "std"}|${cacheKeyFor(opts.query, limit)}`;
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < SEARCH_CACHE_MS) {
    return { ...hit.value, results: hit.value.results.slice(0, limit), cost_usd: 0, provider: `${hit.value.provider} (cached)` };
  }
  const running = searchInFlight.get(key);
  if (running) return running.then((r) => ({ ...r, results: r.results.slice(0, limit), cost_usd: 0 }));
  // Fetch the whole bucket so smaller limits in the same bucket can reuse it.
  const bucket = limit <= 5 ? 5 : limit <= 10 ? 10 : 20;
  const job = runWebSearch({ ...opts, maxResults: bucket })
    .then((res) => {
      if (res.results.length > 0) {
        searchCache.set(key, { at: Date.now(), value: res });
        if (searchCache.size > 200) searchCache.delete(searchCache.keys().next().value!);
      }
      return res;
    })
    .finally(() => searchInFlight.delete(key));
  searchInFlight.set(key, job);
  const res = await job;
  return { ...res, results: res.results.slice(0, limit) };
}

async function runWebSearch(opts: { query: string; maxResults?: number; allowLlmSearch?: boolean }): Promise<WebSearchResponse> {
  const limit = Math.min(20, Math.max(1, opts.maxResults ?? 8));
  const errors: string[] = [];
  const cost = { usd: 0 };

  const providers: Array<{ name: string; fn: () => Promise<WebSearchResult[]> }> = [
    { name: "openserp", fn: () => searchOpenSerp(opts.query, limit, errors) },
    { name: "searxng", fn: () => searchSearXng(opts.query, limit, errors) },
    { name: "serper", fn: () => searchSerper(opts.query, limit, errors) },
    { name: "brave_api", fn: () => searchBraveApi(opts.query, limit, errors) },
    { name: "tavily", fn: () => searchTavily(opts.query, limit, errors) },
    { name: "keyless_html", fn: () => searchKeylessHtml(opts.query, limit, errors) },
    { name: "claude_cli", fn: () => (opts.allowLlmSearch ? searchClaudeCli(opts.query, limit, errors, cost) : Promise.resolve([])) },
    { name: "public_fallback", fn: () => searchPublicFallback(opts.query, limit, errors) },
  ];

  for (const p of providers) {
    const rows = await p.fn();
    if (rows.length > 0) {
      return {
        results: dedupeSearchResults(rows).slice(0, limit),
        provider: p.name,
        errors,
        cost_usd: cost.usd,
      };
    }
  }

  return { results: [], provider: "none", errors, cost_usd: cost.usd };
}

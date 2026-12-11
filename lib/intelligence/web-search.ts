// Free multi-engine web search adapted from resume dash by antigravity (webSearch.ts + openserp/client.ts)
// Provider chain: OpenSERP -> SearXNG -> Serper -> Tavily -> Zero-config Public Search (DuckDuckGo IA + Wikipedia)

export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
  engine: string;
};

export type WebSearchResponse = {
  results: WebSearchResult[];
  provider: string;
  errors: string[];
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
    const data = (await fetchJsonWithTimeout(u.toString(), {}, 10_000)) as {
      results?: Array<{ title?: string; url?: string; content?: string; engine?: string }>;
    };
    return (data.results ?? []).slice(0, limit).map((x) => ({
      title: String(x.title ?? ""),
      url: String(x.url ?? ""),
      snippet: String(x.content ?? ""),
      engine: `searxng:${x.engine ?? "meta"}`,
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

export async function webSearch(opts: { query: string; maxResults?: number }): Promise<WebSearchResponse> {
  const limit = Math.min(20, Math.max(1, opts.maxResults ?? 8));
  const errors: string[] = [];

  const providers: Array<{ name: string; fn: () => Promise<WebSearchResult[]> }> = [
    { name: "openserp", fn: () => searchOpenSerp(opts.query, limit, errors) },
    { name: "searxng", fn: () => searchSearXng(opts.query, limit, errors) },
    { name: "serper", fn: () => searchSerper(opts.query, limit, errors) },
    { name: "tavily", fn: () => searchTavily(opts.query, limit, errors) },
    { name: "public_fallback", fn: () => searchPublicFallback(opts.query, limit, errors) },
  ];

  for (const p of providers) {
    const rows = await p.fn();
    if (rows.length > 0) {
      return {
        results: dedupeSearchResults(rows).slice(0, limit),
        provider: p.name,
        errors,
      };
    }
  }

  return { results: [], provider: "none", errors };
}

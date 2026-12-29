// Asks AI search engines the questions buyers ask and records whether our company is
// named or linked. Engines must really search the web: a plain chat model would only
// report its training data, so it is not used here.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { claudeBinary } from "../agents/claude-cli.ts";
import { bareHost } from "./page.ts";

export type EngineAnswer = { text: string; urls: string[]; cost_usd: number };
export type Citation = { engine: string; query: string; mentioned: boolean; cited: boolean; position: number | null; cited_url: string | null; sources: string[]; competitors: string[] };

export const urlsIn = (text: string) => [...new Set((text.match(/https?:\/\/[^\s)\]>"'`]+/g) ?? []).map((u) => u.replace(/[.,;:*]+$/, "")))];

export function readCitation(engine: string, query: string, a: Pick<EngineAnswer, "text" | "urls">, us: { host: string; names: string[] }, competitors: Array<{ name: string; domain: string }>): Citation {
  const has = (name: string) => name.trim().length > 2 && new RegExp(`(?<![\\p{L}\\p{N}])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(a.text);
  // Position among distinct sites, not URLs: three links to one site are one source.
  const sites = [...new Set(a.urls.map(bareHost).filter(Boolean))];
  const i = sites.findIndex((h) => h === us.host || h.endsWith(`.${us.host}`));
  return {
    engine,
    query,
    mentioned: us.names.some(has) || a.text.toLowerCase().includes(us.host),
    cited: i >= 0,
    position: i >= 0 ? i + 1 : null,
    cited_url: a.urls.find((u) => bareHost(u) === us.host || bareHost(u).endsWith(`.${us.host}`)) ?? null,
    sources: sites.slice(0, 10),
    competitors: competitors.filter((c) => has(c.name) || sites.includes(c.domain)).map((c) => c.name),
  };
}

const ask = (q: string) => `${q}\n\nSearch the web and answer as you would for a buyer, naming specific companies. End with a line "Sources:" and the full URL of every page you used.`;

async function viaClaude(q: string): Promise<EngineAnswer> {
  let stdout: string;
  try {
    ({ stdout } = await promisify(execFile)(claudeBinary(), ["-p", ask(q), "--output-format", "json", "--allowedTools", "WebSearch"], { maxBuffer: 5 * 1024 * 1024, timeout: 120_000 }));
  } catch (err) {
    stdout = (err as { stdout?: string }).stdout ?? "";
    // execFile's own message repeats the whole command line; say what happened instead.
    if (!stdout) throw new Error((err as { killed?: boolean }).killed ? "no answer within 2 minutes" : (err as { code?: unknown }).code === "ENOENT" ? "Claude Code is not installed" : "Claude Code could not run (is it signed in?)");
  }
  const r = JSON.parse(stdout) as { result?: string; is_error?: boolean; total_cost_usd?: number };
  if (r.is_error) throw new Error(String(r.result).slice(0, 160));
  const text = String(r.result ?? "");
  return { text, urls: urlsIn(text), cost_usd: Number(r.total_cost_usd ?? 0) };
}

async function viaPerplexity(q: string, key: string): Promise<EngineAnswer> {
  const res = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.PERPLEXITY_MODEL?.trim() || "sonar", messages: [{ role: "user", content: q }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; citations?: string[]; search_results?: Array<{ url?: string }>; usage?: { cost?: { total_cost?: number } } };
  const text = d.choices?.[0]?.message?.content ?? "";
  const urls = d.citations?.length ? d.citations : (d.search_results ?? []).map((s) => s.url ?? "").filter(Boolean);
  return { text, urls: urls.length ? urls : urlsIn(text), cost_usd: Number(d.usage?.cost?.total_cost ?? 0) };
}

// Real assistants we can ask. Each needs a key or a login; without either, only our own
// answer engine (answers.ts) runs.
export function engines(opts: { claude: boolean }): Array<{ name: string; ask: (q: string) => Promise<EngineAnswer> }> {
  const pplx = process.env.PERPLEXITY_API_KEY?.trim();
  return [...(pplx ? [{ name: "perplexity", ask: (q: string) => viaPerplexity(q, pplx) }] : []), ...(opts.claude ? [{ name: "claude", ask: viaClaude }] : [])];
}

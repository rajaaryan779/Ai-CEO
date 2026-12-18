// Keyword universe for the Intelligence Bot's expand_keywords tool: query
// expansion (alphabet soup + modifiers), autocomplete response parsing, intent
// classification and head-term clustering. Pure functions, no IO.
// Endpoint shapes reimplemented from public behaviour (not ported from SearXNG):
// DuckDuckGo /ac/?type=list and SearXNG /autocompleter return [query, [suggestions]].

export type KeywordIntent = "question" | "comparison" | "commercial" | "informational" | "local";

export const PREFIX_MODIFIERS = ["how", "what", "why", "best", "top"];
export const SUFFIX_MODIFIERS = ["vs", "alternative", "cost", "price", "for", "near me"];

export function normalizeKeyword(raw: string): string {
  return raw.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}'?&+.\- ]+/gu, " ").replace(/\s+/g, " ").trim();
}

// The autocomplete queries to run for a seed, in priority order: the seed itself,
// modifier variants, then seed + a..z.
export function expansionQueries(seed: string): string[] {
  const s = normalizeKeyword(seed);
  if (!s) return [];
  const out = [s, ...PREFIX_MODIFIERS.map((m) => `${m} ${s}`), ...SUFFIX_MODIFIERS.map((m) => `${s} ${m}`)];
  for (let c = 97; c <= 122; c++) out.push(`${s} ${String.fromCharCode(c)}`);
  return [...new Set(out)];
}

// Accepts the OpenSearch suggestion shape [q, [s1, s2]], a flat string array,
// or DuckDuckGo's legacy [{phrase}] objects.
export function parseAutocomplete(body: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(body)) {
    if (body.length >= 2 && typeof body[0] === "string" && Array.isArray(body[1])) list = body[1];
    else list = body;
  }
  return list
    .map((x) => (typeof x === "string" ? x : x && typeof x === "object" && typeof (x as { phrase?: unknown }).phrase === "string" ? (x as { phrase: string }).phrase : ""))
    .map(normalizeKeyword)
    .filter(Boolean);
}

const LOCAL_RE = /\bnear me\b|\bnearby\b|\bnear\b|\blocal\b|\bin my area\b/;
const COMPARISON_RE = /\bvs\.?\b|\bversus\b|\balternatives?\b|\bcompare\b|\bcomparison\b|\bbetter than\b|\bsimilar to\b|\blike\s+\w+\s*$/;
const COMMERCIAL_RE = /\b(price|prices|pricing|cost|costs|cheap|cheapest|affordable|buy|hire|quote|best|top|review|reviews|discount|deal|free trial|for sale|company|companies|agency|agencies|services?|software|developers?|script|template|plans?)\b/;
const QUESTION_RE = /^(how|what|why|when|where|which|who|whom|whose|can|could|does|do|is|are|should|will|would)\b|\?$/;

// Rule order matters: local > comparison > commercial > question > informational,
// so "best uber clone near me" is local and "how much does x cost" is commercial.
export function classifyIntent(keyword: string): KeywordIntent {
  const k = normalizeKeyword(keyword);
  if (LOCAL_RE.test(k)) return "local";
  if (COMPARISON_RE.test(k)) return "comparison";
  if (COMMERCIAL_RE.test(k)) return "commercial";
  if (QUESTION_RE.test(k)) return "question";
  return "informational";
}

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by", "at", "from", "is", "are", "it", "my", "your",
  "how", "what", "why", "when", "where", "which", "who", "do", "does", "can", "i", "you", "vs", "me", "best", "top", "near",
]);

export function tokens(s: string): string[] {
  return normalizeKeyword(s).replace(/[?.]/g, " ").split(" ").filter(Boolean);
}

// The first meaningful token a keyword adds to the seed ("uber clone app cost" -> "cost").
export function headTerm(keyword: string, seed: string): string {
  const seedTokens = new Set(tokens(seed));
  for (const t of tokens(keyword)) {
    if (!seedTokens.has(t) && !STOPWORDS.has(t) && t.length > 1) return t;
  }
  return "(seed)";
}

export type KeywordRow = { keyword: string; intent: KeywordIntent; sources: string[]; head: string };
export type KeywordCluster = { head: string; size: number; keywords: string[] };

// Merges keyword lists from several sources (case/space-insensitive dedupe,
// first-seen order), classifies each, and clusters by head term. Clusters of one
// keyword go into "other".
export function buildKeywordUniverse(
  seed: string,
  bySource: Array<{ source: string; keywords: string[] }>,
  max = 300,
): { keywords: KeywordRow[]; clusters: KeywordCluster[]; intents: Record<KeywordIntent, number> } {
  const rows = new Map<string, KeywordRow>();
  for (const { source, keywords } of bySource) {
    for (const raw of keywords) {
      const k = normalizeKeyword(raw).replace(/\s*\?$/, "?");
      if (!k || k.length > 120) continue;
      const key = k.replace(/[?]/g, "").trim();
      const existing = rows.get(key);
      if (existing) {
        if (!existing.sources.includes(source)) existing.sources.push(source);
        continue;
      }
      if (rows.size >= max) continue;
      rows.set(key, { keyword: k, intent: classifyIntent(k), sources: [source], head: headTerm(k, seed) });
    }
  }
  const keywords = [...rows.values()];
  const groups = new Map<string, string[]>();
  for (const r of keywords) groups.set(r.head, [...(groups.get(r.head) ?? []), r.keyword]);
  const clusters: KeywordCluster[] = [];
  const other: string[] = [];
  for (const [head, list] of groups) {
    if (list.length < 2 && head !== "(seed)") other.push(...list);
    else clusters.push({ head, size: list.length, keywords: list });
  }
  clusters.sort((a, b) => b.size - a.size || a.head.localeCompare(b.head));
  if (other.length) clusters.push({ head: "other", size: other.length, keywords: other });
  const intents: Record<KeywordIntent, number> = { question: 0, comparison: 0, commercial: 0, informational: 0, local: 0 };
  for (const r of keywords) intents[r.intent]++;
  return { keywords, clusters, intents };
}

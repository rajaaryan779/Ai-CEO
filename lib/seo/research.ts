// Keyword clustering by shared results, mapping keywords to our pages, content briefs
// and internal link suggestions. Pure (lib/seo/seo.check.mjs).
import { classifyIntent, tokens, type KeywordIntent } from "../intelligence/keywords.ts";
import { bareHost, isQuestion, pageKey, words, type PageFacts } from "./page.ts";

export type Serp = { keyword: string; results: Array<{ url: string; title: string }> };
const STOP = new Set("a an the and or of to in on for with by at from is are your our you how what why best top vs".split(" "));
const stem = (t: string) => (t.length > 3 ? t.replace(/(?<!s)s$/, "") : t);
// Every meaningful word, repeats kept.
export const bag = (s: string) => tokens(s.replace(/[-_/]+/g, " ")).filter((t) => !STOP.has(t)).map(stem);
export const terms = (s: string) => [...new Set(bag(s))];

// Keywords whose first page shares at least `min` results want the same page.
export function clusterBySerp(serps: Serp[], min = 3): Array<{ primary: string; keywords: string[]; shared: string[] }> {
  const clusters: Array<{ primary: string; keywords: string[]; shared: string[]; urls: Set<string> }> = [];
  for (const s of serps) {
    const urls = new Set(s.results.slice(0, 10).map((r) => pageKey(r.url)));
    const home = clusters.find((c) => [...urls].filter((u) => c.urls.has(u)).length >= min);
    if (home) {
      home.keywords.push(s.keyword);
      home.shared = [...new Set([...home.shared, ...[...urls].filter((u) => home.urls.has(u))])];
    } else clusters.push({ primary: s.keyword, keywords: [s.keyword], shared: [], urls });
  }
  return clusters.map(({ primary, keywords, shared }) => ({ primary, keywords, shared }));
}

export type KeywordPlan = {
  keyword: string;
  intent: KeywordIntent;
  position: number | null;
  page: string | null;
  competing_pages: string[];
  action: "defend" | "improve" | "merge" | "create";
  priority: number;
};

export const positionOf = (serp: Serp, host: string) => {
  const i = serp.results.findIndex((r) => bareHost(r.url) === host);
  return i < 0 ? null : i + 1;
};

const INTENT_WEIGHT: Record<KeywordIntent, number> = { commercial: 5, comparison: 5, local: 4, question: 3, informational: 2 };

// Words that rarely change which page a search wants: "uber clone app" and "uber clone script" are one page.
export const GENERIC = new Set(terms("app application software platform solution service company agency development developer script online system"));
const core = (t: string[]) => t.filter((x) => !GENERIC.has(x)).sort().join(" ");

export function planKeyword(serp: Serp, host: string, ourUrls: string[]): KeywordPlan {
  const intent = classifyIntent(serp.keyword);
  const position = positionOf(serp, host);
  const inSerp = [...new Map(serp.results.filter((r) => bareHost(r.url) === host).map((r) => [pageKey(r.url), r.url])).values()];
  const want = terms(serp.keyword);
  // A page whose address holds every meaningful word of the keyword; the shortest is the closest match.
  const bySlug = ourUrls
    .filter((u) => { const have = new Set(terms(new URL(u).pathname)); return want.length > 0 && (want.every((t) => have.has(t)) || (core(want) !== "" && core(want) === core([...have]))); })
    .sort((a, b) => a.length - b.length);
  const page = inSerp[0] ?? bySlug[0] ?? null;
  const competing_pages = inSerp.length > 1 ? inSerp : [];
  const action = competing_pages.length ? "merge" : position !== null && position <= 3 ? "defend" : page ? "improve" : "create";
  const gain = { merge: 4, improve: position ? 5 : 3, create: 4, defend: 1 }[action];
  return { keyword: serp.keyword, intent, position, page, competing_pages, action, priority: INTENT_WEIGHT[intent] * gain };
}

// Which pages to read when a site has more than we can: the home page, then pages that
// sell, then an even spread of the rest. The same site gives the same pick, so scores
// from two runs compare like with like.
const LOW_VALUE = /\/(?:tag|tags|category|categories|author|page|feed|privacy[^/]*|terms[^/]*|cookie[^/]*|thank[^/]*|login|cart|checkout|my-account|wp-content)(?:\/|$)|\.(?:pdf|jpe?g|png|webp|xml)$/i;
const SELLS = /pricing|price|cost|clone|services?|solutions?|products?|development|software|platform|app|shop|store|book/i;
export function pickPages(home: string, urls: string[], limit: number): string[] {
  const seen = new Set([pageKey(home)]);
  const rest = urls.filter((u) => { const k = pageKey(u); if (seen.has(k) || LOW_VALUE.test(new URL(u).pathname)) return false; seen.add(k); return true; });
  const depth = (u: string) => new URL(u).pathname.split("/").filter(Boolean).length;
  const money = rest.filter((u) => SELLS.test(new URL(u).pathname)).sort((a, b) => depth(a) - depth(b) || a.length - b.length || a.localeCompare(b)).slice(0, Math.ceil((limit - 1) / 2));
  const others = rest.filter((u) => !money.includes(u)).sort();
  const want = Math.min(others.length, limit - 1 - money.length);
  const spread = Array.from({ length: want }, (_, i) => others[Math.floor((i * others.length) / want)]);
  return [home, ...money, ...spread];
}

// ---------- content brief ----------

export type Brief = {
  keyword: string;
  intent: KeywordIntent;
  target_words: number;
  word_counts: Array<{ url: string; words: number }>;
  sections: Array<{ heading: string; used_by: number; variants: string[] }>;
  questions: string[];
  tables_used: number;
  faq_used: number;
};

const median = (n: number[]) => { const s = [...n].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const overlap = (a: string[], b: string[]) => { const B = new Set(b); const hit = a.filter((x) => B.has(x)).length; return hit / Math.max(1, new Set([...a, ...b]).size); };
const BOILERPLATE = /^(share|related|recent|leave a|comments?|table of contents|contact|get in touch|subscribe|about (us|the author)|read more|our (offices?|clients|partners)|follow|quick links|categories|tags|newsletter|testimonials?|let'?s talk|(book|request|schedule) a|conclusion|final thoughts|faqs?$|frequently asked)/i;

export function buildBrief(keyword: string, pages: PageFacts[], extraQuestions: string[] = []): Brief {
  const kw = new Set(terms(keyword));
  const groups: Array<{ heading: string; key: string[]; pages: Set<string>; variants: Set<string> }> = [];
  for (const p of pages) {
    for (const h of p.headings.filter((h) => h.level === 2 || h.level === 3)) {
      const n = words(h.text).length;
      if (n < 2 || n > 14 || BOILERPLATE.test(h.text) || isQuestion(h.text)) continue;
      // The keyword's own words are in most headings, so they say nothing about the topic.
      const key = terms(h.text).filter((t) => !kw.has(t));
      if (!key.length) continue;
      const g = groups.find((g) => overlap(g.key, key) >= 0.5);
      if (g) { g.pages.add(p.url); g.variants.add(h.text); }
      else groups.push({ heading: h.text, key, pages: new Set([p.url]), variants: new Set([h.text]) });
    }
  }
  const questions: string[] = [];
  const seen: string[][] = [];
  for (const q of [...pages.flatMap((p) => p.headings.filter((h) => isQuestion(h.text) && words(h.text).length <= 18).map((h) => h.text)), ...extraQuestions]) {
    const t = terms(q);
    if (!t.length || seen.some((s) => overlap(s, t) >= 0.7)) continue;
    seen.push(t);
    questions.push(q);
  }
  // Very short results are app or listing pages; they would drag the target down.
  const counts = pages.map((p) => ({ url: p.url, words: p.word_count }));
  const usable = counts.map((c) => c.words).filter((n) => n >= 300);
  return {
    keyword,
    intent: classifyIntent(keyword),
    target_words: usable.length ? Math.min(3000, Math.max(800, Math.round(median(usable) / 100) * 100)) : 1200,
    word_counts: counts,
    // One page alone is that page's own layout, not something searchers expect.
    sections: groups.filter((g) => g.pages.size > 1).sort((a, b) => b.pages.size - a.pages.size).slice(0, 12).map((g) => ({ heading: g.heading, used_by: g.pages.size, variants: [...g.variants].slice(0, 4) })),
    questions: questions.slice(0, 12),
    tables_used: pages.filter((p) => p.tables > 0).length,
    faq_used: pages.filter((p) => p.schema_types.includes("FAQPage") || p.headings.some((h) => /^(faqs?|frequently asked)/i.test(h.text))).length,
  };
}

// ---------- internal links ----------

export type LinkIdea = { from: string; anchor: string; context: string };

// Pages that mention the target's topic in body text but do not link to it.
export function linkIdeas(target: string, phrases: string[], pages: PageFacts[]): { inbound: Array<{ from: string; anchor: string }>; ideas: LinkIdea[] } {
  const key = pageKey(target);
  const inbound: Array<{ from: string; anchor: string }> = [];
  const ideas: LinkIdea[] = [];
  for (const p of pages) {
    if (pageKey(p.url) === key) continue;
    const links = p.internal_links.filter((l) => pageKey(l.href) === key);
    if (links.length) { inbound.push({ from: p.url, anchor: links.find((l) => l.anchor)?.anchor ?? "" }); continue; }
    for (const phrase of phrases) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${phrase.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s-]+/g, "[\\s-]+")}(?![\\p{L}\\p{N}])`, "iu");
      const para = p.paragraphs.find((t) => re.test(t));
      if (!para) continue;
      const m = re.exec(para)!;
      ideas.push({ from: p.url, anchor: m[0], context: para.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80).trim() });
      break;
    }
  }
  return { inbound, ideas };
}

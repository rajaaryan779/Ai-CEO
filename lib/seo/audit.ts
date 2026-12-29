// Technical SEO rules: page issues, site-wide issues, AI crawler access and
// llms.txt validation. Pure (lib/seo/seo.check.mjs).
import { isAllowedByRobots, parseRobotsTxt } from "../intelligence/robots.ts";
import { pageKey, type PageFacts } from "./page.ts";

export type Severity = "critical" | "warning" | "notice";
export type Issue = { id: string; severity: Severity; title: string; fix: string; urls: string[] };

type Rule = { id: string; severity: Severity; title: string; fix: string; bad: (p: PageFacts) => boolean };

const RULES: Rule[] = [
  { id: "http_error", severity: "critical", title: "Page returns an error", fix: "Restore the page, or remove it from the sitemap and redirect it (301).", bad: (p) => p.status >= 400 },
  { id: "noindex", severity: "critical", title: "Page in the sitemap is set to noindex", fix: "Remove noindex if the page should rank; otherwise take it out of the sitemap.", bad: (p) => /noindex|\bnone\b/.test(p.robots) },
  { id: "canonical_elsewhere", severity: "warning", title: "Canonical points to a different page", fix: "Point the canonical at this page, or list only the canonical page in the sitemap.", bad: (p) => { try { return Boolean(p.canonical) && pageKey(new URL(p.canonical, p.url).toString()) !== pageKey(p.url); } catch { return true; } } },
  { id: "no_canonical", severity: "notice", title: "No canonical tag", fix: "Add a self-referencing canonical.", bad: (p) => !p.canonical },
  { id: "no_title", severity: "critical", title: "Missing title tag", fix: "Write a unique title with the main search phrase first.", bad: (p) => !p.title },
  { id: "title_length", severity: "notice", title: "Title is likely to be cut or is very short", fix: "Aim for 30 to 65 characters.", bad: (p) => Boolean(p.title) && (p.title.length < 30 || p.title.length > 65) },
  { id: "no_description", severity: "warning", title: "Missing meta description", fix: "Write 120 to 160 characters that give a reason to click.", bad: (p) => !p.meta_description },
  { id: "description_length", severity: "notice", title: "Meta description too short or long", fix: "Aim for 120 to 160 characters.", bad: (p) => Boolean(p.meta_description) && (p.meta_description.length < 70 || p.meta_description.length > 165) },
  { id: "no_h1", severity: "warning", title: "No H1 heading", fix: "Add one H1 that says what the page is about.", bad: (p) => p.h1.length === 0 },
  { id: "many_h1", severity: "notice", title: "More than one H1", fix: "Keep one H1 and turn the rest into H2s.", bad: (p) => p.h1.length > 1 },
  { id: "thin", severity: "warning", title: "Thin content (under 300 words)", fix: "Answer the visitor's main questions, or merge the page into a stronger one.", bad: (p) => p.word_count < 300 },
  { id: "alt", severity: "notice", title: "Images without alt text", fix: "Describe each meaningful image; use alt=\"\" for decoration.", bad: (p) => p.images_missing_alt > 0 },
  { id: "no_schema", severity: "notice", title: "No structured data", fix: "Add JSON-LD that matches the page (generate_schema can draft it).", bad: (p) => p.schema_types.length === 0 },
  { id: "bad_schema", severity: "warning", title: "Structured data is not valid JSON", fix: "Fix the JSON-LD block; search engines ignore it as it is.", bad: (p) => p.json_ld_errors > 0 },
  { id: "no_viewport", severity: "warning", title: "No mobile viewport tag", fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.", bad: (p) => !p.viewport },
  { id: "no_lang", severity: "notice", title: "No language on the html tag", fix: "Add lang=\"en\" (or the page's language).", bad: (p) => !p.lang },
  { id: "no_og", severity: "notice", title: "No social preview image", fix: "Set og:image (1200x630).", bad: (p) => !p.og_image },
];

function duplicates(pages: PageFacts[], pick: (p: PageFacts) => string) {
  const by = new Map<string, string[]>();
  for (const p of pages) {
    const v = pick(p).toLowerCase();
    if (v) by.set(v, [...(by.get(v) ?? []), p.url]);
  }
  return [...by.values()].filter((u) => u.length > 1).flat();
}

const WEIGHT: Record<Severity, number> = { critical: 25, warning: 10, notice: 3 };
const ORDER: Record<Severity, number> = { critical: 0, warning: 1, notice: 2 };

// Score: 100 minus each issue's weight times the share of audited pages it affects
// (site-wide issues count in full), so it is comparable between runs of any size.
export function auditSite(pages: PageFacts[], siteIssues: Issue[] = []): { score: number; issues: Issue[]; counts: Record<Severity, number> } {
  const issues: Issue[] = [];
  const live = pages.filter((p) => p.status < 400);
  for (const r of RULES) {
    const urls = (r.id === "http_error" ? pages : live).filter(r.bad).map((p) => p.url);
    if (urls.length) issues.push({ id: r.id, severity: r.severity, title: r.title, fix: r.fix, urls });
  }
  const indexable = live.filter((p) => !/noindex/.test(p.robots));
  const dupT = duplicates(indexable, (p) => p.title);
  if (dupT.length) issues.push({ id: "dup_title", severity: "warning", title: "Pages share the same title", fix: "Give each page its own title, or merge pages that target the same search.", urls: dupT });
  const dupD = duplicates(indexable, (p) => p.meta_description);
  if (dupD.length) issues.push({ id: "dup_description", severity: "notice", title: "Pages share the same meta description", fix: "Write one per page.", urls: dupD });

  let penalty = siteIssues.reduce((n, i) => n + WEIGHT[i.severity], 0);
  for (const i of issues) penalty += WEIGHT[i.severity] * (i.urls.length / Math.max(1, pages.length));
  const all = [...siteIssues, ...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.urls.length - a.urls.length);
  const counts = { critical: 0, warning: 0, notice: 0 };
  for (const i of all) counts[i.severity]++;
  return { score: Math.max(0, Math.round(100 - penalty)), issues: all, counts };
}

// "search" bots decide whether AI answers can cite the site; "training" bots are the owner's choice.
export const AI_CRAWLERS = [
  { agent: "Googlebot", owner: "Google Search and AI Overviews", use: "search" },
  { agent: "Bingbot", owner: "Bing and Copilot", use: "search" },
  { agent: "OAI-SearchBot", owner: "ChatGPT search", use: "search" },
  { agent: "ChatGPT-User", owner: "ChatGPT, when a user asks", use: "search" },
  { agent: "PerplexityBot", owner: "Perplexity", use: "search" },
  { agent: "Claude-SearchBot", owner: "Claude search", use: "search" },
  { agent: "Claude-User", owner: "Claude, when a user asks", use: "search" },
  { agent: "GPTBot", owner: "OpenAI model training", use: "training" },
  { agent: "ClaudeBot", owner: "Anthropic model training", use: "training" },
  { agent: "Google-Extended", owner: "Gemini training", use: "training" },
  { agent: "CCBot", owner: "Common Crawl", use: "training" },
] as const;

export function aiCrawlerAccess(robotsTxt: string) {
  return AI_CRAWLERS.map((c) => ({ ...c, allowed: isAllowedByRobots("/", parseRobotsTxt(robotsTxt, c.agent)) }));
}

export function validateLlmsTxt(body: string, contentType = "text/plain"): string[] {
  const problems: string[] = [];
  const text = body.replace(/^\uFEFF/, "").trim();
  if (/text\/html/i.test(contentType) || /^<(!doctype|html)/i.test(text)) return ["it is an HTML page, not a text file"];
  if (!text) return ["it is empty"];
  if (!/^# \S/.test(text)) problems.push("it must start with '# Site name'");
  if ((text.match(/^# /gm) ?? []).length > 1) problems.push("it has more than one top-level heading");
  if (!/^- \[[^\]]+\]\(https?:\/\/[^)]+\)/m.test(text)) problems.push("it lists no links in '- [Title](URL)' form");
  return problems;
}

// ---------- change monitoring ----------

export type PageSnapshot = { status: number; title: string; description: string; canonical: string; noindex: boolean; h1: string; schema: string[]; words: number };
export const snapshotOf = (p: PageFacts): PageSnapshot => ({
  status: p.status,
  title: p.title,
  description: p.meta_description,
  canonical: p.canonical,
  noindex: /noindex/.test(p.robots),
  h1: p.h1[0] ?? "",
  schema: [...p.schema_types].sort(),
  words: p.word_count,
});

export type Drift = { url: string; field: string; severity: Severity; before: string; after: string };
export function diffPage(url: string, a: PageSnapshot, b: PageSnapshot): Drift[] {
  const out: Drift[] = [];
  const add = (field: string, severity: Severity, before: unknown, after: unknown) => out.push({ url, field, severity, before: String(before || "(empty)"), after: String(after || "(empty)") });
  if (a.status !== b.status) add("status", b.status >= 400 ? "critical" : "notice", a.status, b.status);
  // An error page's title and text are not edits to the real page.
  if (b.status >= 400) return out;
  if (a.noindex !== b.noindex) add("noindex", b.noindex ? "critical" : "notice", a.noindex, b.noindex);
  if (a.canonical !== b.canonical) add("canonical", "critical", a.canonical, b.canonical);
  if (a.title !== b.title) add("title", b.title ? "warning" : "critical", a.title, b.title);
  if (a.h1 !== b.h1) add("h1", "warning", a.h1, b.h1);
  if (a.description !== b.description) add("meta description", b.description ? "notice" : "warning", a.description, b.description);
  const lost = a.schema.filter((t) => !b.schema.includes(t));
  if (lost.length) add("structured data", "warning", lost.join(", "), "removed");
  if (a.words >= 100 && Math.abs(b.words - a.words) / a.words > 0.3) add("word count", b.words < a.words ? "warning" : "notice", a.words, b.words);
  return out;
}

// GEO (will an AI answer trust and cite this?) and AEO (is there an answer ready to
// lift?) scores. Each check is a count from the page, never a model's opinion. The GEO
// weights follow Aggarwal et al., KDD '24 (arXiv:2311.09735): statistics, citations and
// quotations raised visibility in generated answers; keyword stuffing did not.
import { isQuestion, words, type PageFacts } from "./page.ts";

export type ReadinessCheck = { id: string; group: "geo" | "aeo"; label: string; points: number; max: number; found: string; fix: string };
export type Readiness = { geo: number; aeo: number; checks: ReadinessCheck[]; keyword_density_pct: number | null };

const STAT = /[$€£₹]\s?\d[\d,.]*|\b\d[\d,.]*\s?%|\b\d[\d,.]*\s?(?:percent|x|hours?|days?|weeks?|months?|ms|seconds?|minutes?|users?|customers?|clients?|countries|apps?|projects?|million|billion)\b|\b\d{1,3}(?:,\d{3})+\b/gi;
export const countStats = (text: string) => new Set((text.match(STAT) ?? []).map((s) => s.toLowerCase().replace(/\s/g, ""))).size;

export function phraseCount(text: string, phrase: string): number {
  const norm = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const p = norm(phrase);
  // Doubled spaces: two neighbouring uses must not share the space between them.
  const wide = (t: string) => t.replace(/ /g, "  ");
  return p.trim() ? wide(norm(text)).split(wide(p).slice(1, -1)).length - 1 : 0;
}

// Uses of the phrase per 100 words.
export function keywordDensity(text: string, phrase: string): number {
  const n = words(text).length;
  return n ? Math.round((phraseCount(text, phrase) / n) * 10_000) / 100 : 0;
}

export function scoreReadiness(p: PageFacts, opts: { brand?: string; keyword?: string } = {}): Readiness {
  const checks: ReadinessCheck[] = [];
  const add = (group: "geo" | "aeo", id: string, label: string, max: number, share: number, found: string, fix: string) =>
    checks.push({ id, group, label, max, points: Math.round(max * Math.max(0, Math.min(1, share))), found, fix });

  const stats = countStats(p.text);
  add("geo", "stats", "Concrete numbers", 30, stats / 3, `${stats} distinct figure(s)`, "Add real figures you can prove: prices, timelines, results.");
  const social = /(facebook|twitter|x|instagram|linkedin|youtube|pinterest|tiktok|whatsapp|wa|goo|google|apple|play\.google|t)\.(com|me|gl)$/;
  const sources = new Set(p.external_links.map((l) => new URL(l.href).hostname.replace(/^www\./, "")).filter((h) => !social.test(h)));
  add("geo", "sources", "Links to outside sources", 25, sources.size / 2, `${sources.size} source site(s)`, "Link facts to the study, standard or documentation they come from.");
  const quotes = p.blockquotes + (p.text.match(/["“][^"”]{40,300}["”]\s*[-–—,]\s*[A-Z][a-z]+/g) ?? []).length;
  add("geo", "quotes", "Named quotation", 20, quotes, `${quotes} quotation(s)`, "Quote a named founder, expert or customer (a real one, with permission).");
  const intro = words(p.text).slice(0, 120).join(" ").toLowerCase();
  const brand = opts.brand?.trim().toLowerCase();
  const long = p.paragraphs.filter((t) => words(t).length > 90).length;
  add("geo", "entity", "Says who and what, early and plainly", 15, (!brand || intro.includes(brand) ? 0.6 : 0) + (long === 0 ? 0.4 : 0), `${!brand ? "brand not given" : intro.includes(brand) ? "brand named early" : "brand not in the first 120 words"}, ${long} over-long paragraph(s)`, "Name the company and what it does in the opening, and split paragraphs over 90 words.");
  const density = opts.keyword ? keywordDensity(p.text, opts.keyword) : null;
  add("geo", "stuffing", "No keyword stuffing", 10, density === null || density <= 2.5 ? 1 : 0, density === null ? "no keyword given" : `"${opts.keyword}" ${density} times per 100 words`, "Use the phrase less often; write naturally.");

  const questions = p.headings.filter((h) => h.level > 1 && isQuestion(h.text));
  add("aeo", "questions", "Headings phrased as questions", 25, questions.length / 3, `${questions.length} question heading(s)`, "Turn the questions buyers ask into H2 or H3 headings.");
  const direct = questions.filter((h) => { const n = words(h.answer).length; return n >= 25 && n <= 75; });
  add("aeo", "answers", "Short direct answer under each question", 35, questions.length ? direct.length / Math.min(3, questions.length) : 0, `${direct.length} of ${questions.length} answered in 25 to 75 words`, "Open each answer with 40 to 60 words that stand on their own.");
  add("aeo", "structure", "Table or list", 15, (p.tables ? 0.6 : 0) + (p.lists ? 0.4 : 0), `${p.tables} table(s), ${p.lists} list(s)`, "Put prices, steps or comparisons in a table or a list.");
  add("aeo", "schema", "Structured data", 10, p.schema_types.length ? 1 : 0, p.schema_types.slice(0, 6).join(", ") || "none", "Add JSON-LD (generate_schema drafts it).");
  add("aeo", "trust", "Author and date shown", 15, (p.has_author ? 0.5 : 0) + (p.has_date ? 0.5 : 0), `${p.has_author ? "author" : "no author"}, ${p.has_date ? "date" : "no date"}`, "Show a real author and a last-updated date.");

  const total = (g: "geo" | "aeo") => checks.filter((c) => c.group === g).reduce((n, c) => n + c.points, 0);
  return { geo: total("geo"), aeo: total("aeo"), checks, keyword_density_pct: density };
}

// What stops an article at the publish gate. A low GEO score alone does not: that would
// push the writer to invent quotes and figures.
export function articleGateProblems(a: { internalLinks: number; text: string; keyword?: string }): string[] {
  const out: string[] = [];
  if (a.internalLinks < 2) out.push(`only ${a.internalLinks} link(s) to our own pages (needs 2)`);
  const density = a.keyword ? keywordDensity(a.text, a.keyword) : 0;
  if (density > 2.5) out.push(`keyword stuffing: "${a.keyword}" ${density} times per 100 words (limit 2.5)`);
  return out;
}

// Deterministic competitor-analysis helpers for the Intelligence Bot.
// Rules ported from claude-seo 2.5.0 (MIT, agricidaniel): seo-content-brief
// excluded-domains list, seo-sxo page-type taxonomy + SERP consensus, and
// scripts/content_quality.py. Everything here is computed in code so the
// numbers in a competitor report never come from the model.
// No imports: node lib/intelligence/competitor.check.mjs runs this file directly.

// ---------- 1. Competitor discovery filter ----------

const EXCLUDED_DOMAINS = [
  "wikipedia.org", "britannica.com", "investopedia.com", "webmd.com", "healthline.com", "mayoclinic.org",
  "facebook.com", "instagram.com", "twitter.com", "x.com", "linkedin.com", "pinterest.com", "tiktok.com",
  "youtube.com", "reddit.com", "quora.com", "threads.net",
  "medium.com", "substack.com", "blogger.com", "blogspot.com", "wordpress.com", "wix.com", "squarespace.com",
  "google.com", "bing.com", "yahoo.com", "duckduckgo.com", "baidu.com",
  "amazon.com", "amazon.com.au", "amazon.co.uk", "amazon.in", "ebay.com", "etsy.com", "shopify.com", "alibaba.com",
  "stackoverflow.com", "stackexchange.com", "github.com",
  "bbc.com", "bbc.co.uk", "cnn.com", "forbes.com", "techcrunch.com", "theverge.com", "nytimes.com",
  "businessinsider.com", "wsj.com", "reuters.com", "bloomberg.com",
  "statista.com", "ibisworld.com", "similarweb.com",
  "yelp.com", "tripadvisor.com", "trustpilot.com", "yellowpages.com", "bark.com", "thumbtack.com", "angi.com",
  "homeadvisor.com", "g2.com", "capterra.com", "clutch.co", "goodfirms.co", "glassdoor.com",
  "semrush.com", "ahrefs.com", "moz.com", "neilpatel.com", "backlinko.com", "searchengineland.com",
  "searchenginejournal.com", "yoast.com", "majestic.com",
  "chatgpt.com", "openai.com", "claude.ai", "perplexity.ai", "gemini.google.com", "copilot.microsoft.com",
];
const EXCLUDED_TLD_SUFFIXES = [".gov", ".gov.au", ".gov.uk", ".gov.nz", ".gc.ca", ".edu", ".edu.au", ".ac.uk", ".ac.nz", ".gov.in", ".ac.in"];
const EXCLUDED_PATH_PARTS = [
  "/tag/", "/tags/", "/author/", "/category/", "/archive/", "/feed/", "/rss/", "/wp-json/", "/wp-admin/",
  "/login", "/signup", "/register", "/cart", "/checkout", "/terms", "/privacy", "/cookie-policy", "/disclaimer",
  "/sitemap", "/robots.txt",
];

export function hostOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return "";
  }
}

function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

// Why a search result is not a direct competitor, or null when it may be one.
export function exclusionReason(url: string, ownDomains: string[] = []): string | null {
  const host = hostOf(url);
  if (!host) return "invalid_url";
  if (ownDomains.some((d) => d && matchesDomain(host, d.replace(/^www\./, "").toLowerCase()))) return "own_site";
  if (EXCLUDED_DOMAINS.some((d) => matchesDomain(host, d))) return "aggregator_or_platform";
  if (EXCLUDED_TLD_SUFFIXES.some((s) => host.endsWith(s))) return "gov_or_edu";
  const path = (() => {
    try {
      return new URL(url).pathname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (EXCLUDED_PATH_PARTS.some((p) => path.includes(p))) return "utility_path";
  return null;
}

export type SerpResult = { title: string; url: string; snippet: string };

// Keep the first organic result per domain that is a plausible direct competitor.
export function discoverCompetitors<T extends SerpResult>(
  results: T[],
  ownDomains: string[] = [],
  limit = 5,
): { competitors: Array<T & { domain: string }>; excluded: Array<{ url: string; reason: string }>; thin_landscape: boolean } {
  const seen = new Set<string>();
  const competitors: Array<T & { domain: string }> = [];
  const excluded: Array<{ url: string; reason: string }> = [];
  for (const r of results) {
    const reason = exclusionReason(r.url, ownDomains);
    if (reason) {
      excluded.push({ url: r.url, reason });
      continue;
    }
    const domain = hostOf(r.url);
    if (seen.has(domain)) continue;
    seen.add(domain);
    if (competitors.length < limit) competitors.push({ ...r, domain });
  }
  return { competitors, excluded, thin_landscape: competitors.length < 3 };
}

// ---------- 2. Page-type classification (seo-sxo taxonomy, priority order) ----------

export type PageType = "tool" | "local" | "comparison" | "product" | "landing" | "service" | "hybrid" | "blog";

export type PageSignals = {
  url: string;
  title: string;
  word_count: number;
  has_table: boolean;
  form_inputs: number;
  has_price: boolean;
  has_cart_button: boolean;
  has_address: boolean;
  has_map: boolean;
  has_byline_or_date: boolean;
  cta_count: number;
  nav_link_count: number;
  has_process_section: boolean;
  has_case_studies: boolean;
  schema_types: string[];
};

export function classifyPageType(s: PageSignals): PageType {
  const tu = `${s.title} ${s.url}`.toLowerCase();
  const schema = s.schema_types.map((t) => t.toLowerCase());
  if (schema.includes("webapplication") || (s.form_inputs >= 3 && /\b(calculator|estimator|generator|checker|free .*tool|tool)\b/.test(tu))) return "tool";
  const isArticle =
    /\/blog\/|\/news\/|\/insights\/|\/articles?\//.test(s.url.toLowerCase()) || schema.some((t) => t === "article" || t === "blogposting" || t === "newsarticle");
  // "X vs Y", "alternatives", and "10 best / top 10 ..." roundups compare vendors.
  if (/\b(vs\.?|versus)\b/.test(tu) || (/\b(alternatives?|compare|comparison)\b/.test(tu) && s.has_table) || /\b(\d+\s+(best|top)|(best|top)\s+\d+)\b/.test(tu)) return "comparison";
  // A sitewide LocalBusiness schema in the footer doesn't make an article a local page.
  if ((s.has_address && s.has_map) || (schema.includes("localbusiness") && !isArticle)) return "local";
  if ((s.has_price && s.has_cart_button) || schema.includes("product")) return "product";
  if (isArticle) return s.cta_count >= 3 ? "hybrid" : "blog";
  if (s.cta_count >= 3 && s.nav_link_count <= 8) return "landing";
  if (s.has_process_section || s.has_case_studies || schema.includes("service") || schema.includes("professionalservice")) return "service";
  if (s.has_byline_or_date && s.word_count > 800) return s.cta_count >= 3 ? "hybrid" : "blog";
  if (s.cta_count >= 2) return "landing";
  return "blog";
}

export function serpConsensus(types: PageType[]): { dominant: PageType | null; share: number; verdict: "strong" | "mixed" | "fragmented" | "none" } {
  if (types.length === 0) return { dominant: null, share: 0, verdict: "none" };
  const counts = new Map<PageType, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  const [dominant, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = Math.round((n / types.length) * 100);
  return { dominant, share, verdict: share > 60 ? "strong" : share >= 40 ? "mixed" : "fragmented" };
}

// ---------- 3. Content quality (port of claude-seo scripts/content_quality.py) ----------

const FILLER_PHRASES = [
  "it's important to note that", "in this article, we'll explore", "in this article we will explore",
  "in today's fast-paced world", "in today's digital age", "in today's competitive landscape", "needless to say",
  "at the end of the day", "when it comes to", "when all is said and done", "in the realm of", "in the world of",
  "the bottom line is", "without further ado", "first and foremost", "last but not least", "for what it's worth",
  "it goes without saying", "as we all know", "the truth is that", "the fact of the matter is", "more often than not",
  "let's dive in", "let's dive into", "let's take a closer look", "let's take a deeper look",
];
const AI_PATTERNS = [
  "delve into", "delve deeper into", "in the ever-evolving", "ever-evolving landscape", "ever-changing landscape",
  "in the dynamic landscape", "navigating the", "navigate the complexities", "tapestry of", "rich tapestry",
  "intricate tapestry", "embark on a journey", "embarking on this", "a testament to", "a beacon of",
  "the cornerstone of", "a cornerstone of", "at the heart of", "at its core", "in essence,", "in conclusion,",
  "ultimately,", "moreover,", "furthermore,", "however, it's worth noting", "it's worth noting that", "by leveraging",
  "leverage the power of", "leveraging the power of", "harness the power of", "unlock the potential",
  "unlock the full potential", "the realm of possibilities", "open up a world of", "a world of possibilities",
  "elevate your", "transform your", "revolutionize the way", "game-changer", "game-changing", "cutting-edge",
  "state-of-the-art", "in summary,", "to summarize,", "to put it simply,", "in a nutshell,",
];

const TOKEN_RE = /[A-Za-z][A-Za-z'-]*/g;
const NUMBER_RE = /\b\d+(?:[.,]\d+)?(?:%|st|nd|rd|th)?\b/g;
const ENTITY_RE = /\b(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/g;

export type ContentQuality = {
  tokens: number;
  filler_score: number;
  ai_pattern_score: number;
  information_density: number;
  repetition: number;
  flesch_reading_ease: number | null;
  overall: number;
  flags: string[];
};

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

// Flesch Reading Ease: 206.835 - 1.015*(words/sentences) - 84.6*(syllables/words). Target 60-70.
export function fleschReadingEase(text: string): number | null {
  const words = text.match(TOKEN_RE) ?? [];
  if (words.length < 30) return null;
  const sentences = (text.match(/[.!?]+(\s|$)/g) ?? []).length;
  // Menus and app UI text have almost no sentence ends; Flesch is meaningless there.
  if (sentences < 3 || words.length / sentences > 60) return null;
  const syllables = words.reduce((n, w) => n + countSyllables(w), 0);
  const score = 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syllables / words.length);
  return Math.round(Math.max(0, Math.min(100, score)) * 10) / 10;
}

export function contentQuality(text: string): ContentQuality {
  const tokens = (text.match(TOKEN_RE) ?? []).map((t) => t.toLowerCase());
  const n = tokens.length;
  const lower = text.toLowerCase();
  const scale = Math.max(1, n / 1000);
  const fillerHits = FILLER_PHRASES.filter((p) => lower.includes(p)).length;
  const aiHits = AI_PATTERNS.filter((p) => lower.includes(p)).length;
  const filler_score = Math.min(100, Math.round((fillerHits / scale) * 25));
  const ai_pattern_score = Math.min(100, Math.round((aiHits / scale) * 15));

  const entities = (text.match(ENTITY_RE) ?? []).length;
  const numbers = (text.match(NUMBER_RE) ?? []).length;
  const densityPer100 = ((entities + numbers) * 100) / Math.max(1, n);
  const information_density = Math.round(Math.min(1, densityPer100 / 10) * 100) / 100;

  let repetition = 0;
  if (n >= 4) {
    const bigrams = new Map<string, number>();
    for (let i = 0; i < n - 1; i++) {
      const k = `${tokens[i]} ${tokens[i + 1]}`;
      bigrams.set(k, (bigrams.get(k) ?? 0) + 1);
    }
    const repeated = [...bigrams.values()].filter((c) => c > 1).length;
    repetition = Math.round((repeated / Math.max(1, bigrams.size)) * 100);
  }

  const overall = Math.round(
    (100 - filler_score) * 0.25 +
      (100 - ai_pattern_score) * 0.25 +
      information_density * 100 * 0.25 +
      (100 - repetition) * 0.15 +
      Math.min(100, n / 10) * 0.1,
  );
  const flags: string[] = [];
  if (filler_score >= 50) flags.push("filler");
  if (ai_pattern_score >= 40) flags.push("ai_patterns");
  if (information_density < 0.2) flags.push("low_density");
  if (repetition >= 30) flags.push("repetitive");
  if (n < 300) flags.push("thin_content");
  return { tokens: n, filler_score, ai_pattern_score, information_density, repetition, flesch_reading_ease: fleschReadingEase(text), overall, flags };
}

// ---------- 4. On-page SEO checks (claude-seo meta rules + word-count floors) ----------

const WORD_FLOORS: Record<PageType, number> = {
  blog: 1500, comparison: 1500, service: 800, landing: 500, hybrid: 800, product: 300, local: 500, tool: 300,
};

export type SeoCheck = { id: string; ok: boolean; detail: string };

export function onPageSeoChecks(p: {
  url: string;
  title: string;
  meta_description: string;
  h1_count: number;
  word_count: number;
  schema_types: string[];
  page_type: PageType;
  is_homepage?: boolean;
}): { score: number; checks: SeoCheck[] } {
  const floor = p.is_homepage ? 500 : WORD_FLOORS[p.page_type];
  const checks: SeoCheck[] = [
    { id: "title_length", ok: p.title.length >= 30 && p.title.length <= 65, detail: `title ${p.title.length} chars (target 50-60)` },
    { id: "meta_description", ok: p.meta_description.length >= 120 && p.meta_description.length <= 160, detail: `meta ${p.meta_description.length} chars (target 130-150)` },
    { id: "single_h1", ok: p.h1_count === 1, detail: `${p.h1_count} H1 tag(s)` },
    { id: "word_floor", ok: p.word_count >= floor, detail: `${p.word_count} words (floor ${floor} for ${p.is_homepage ? "homepage" : p.page_type})` },
    { id: "structured_data", ok: p.schema_types.length > 0, detail: p.schema_types.length ? `schema: ${p.schema_types.join(", ")}` : "no JSON-LD schema" },
    { id: "https", ok: p.url.startsWith("https://"), detail: p.url.startsWith("https://") ? "https" : "not https" },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  return { score, checks };
}

// ---------- 5. Site profile + feature matrix ----------

export type SiteFeature =
  | "pricing_page" | "case_studies" | "blog" | "free_trial_or_demo" | "contact_or_quote_form" | "live_chat"
  | "testimonials" | "faq" | "organization_schema" | "analytics" | "booking_link" | "careers" | "portfolio";

export const FEATURE_LABELS: Record<SiteFeature, string> = {
  pricing_page: "Public pricing page",
  case_studies: "Case studies",
  blog: "Blog / content hub",
  free_trial_or_demo: "Free trial / demo CTA",
  contact_or_quote_form: "Contact / quote form",
  live_chat: "Live chat widget",
  testimonials: "Testimonials / reviews",
  faq: "FAQ section or FAQPage schema",
  organization_schema: "Organization schema",
  analytics: "Analytics / tag manager",
  booking_link: "Meeting booking link",
  careers: "Careers page",
  portfolio: "Portfolio / work showcase",
};

export type SitePageInput = {
  url: string;
  title: string;
  headings: string[];
  text: string;
  schema_types: string[];
  page_type: PageType;
  cta_texts: string[];
  form_inputs: number;
};

export function detectSiteFeatures(pages: SitePageInput[], tech: string[]): Record<SiteFeature, boolean> {
  const urls = pages.map((p) => p.url.toLowerCase()).join(" ");
  const heads = pages.flatMap((p) => [p.title, ...p.headings]).join(" ").toLowerCase();
  const text = pages.map((p) => p.text).join(" ").toLowerCase();
  const ctas = pages.flatMap((p) => p.cta_texts).join(" ").toLowerCase();
  const schema = new Set(pages.flatMap((p) => p.schema_types.map((t) => t.toLowerCase())));
  const techSet = new Set(tech.map((t) => t.toLowerCase()));
  const has = (re: RegExp, ...hay: string[]) => hay.some((h) => re.test(h));
  return {
    pricing_page: has(/\/(pricing|plans|price)\b/, urls) || has(/\bpricing\b|\bplans? (&|and) pricing\b/, heads),
    case_studies: has(/case[-_ ]stud(y|ies)|success[-_ ]stor(y|ies)/, urls, heads),
    blog:
      has(/\/(blog|insights|articles|resources|news)\b/, urls) ||
      pages.some((p) => p.page_type === "blog" || p.schema_types.some((t) => /^(blogposting|article|newsarticle)$/i.test(t))),
    free_trial_or_demo: has(/free trial|start (for )?free|book (a )?demo|request (a )?demo|get (a )?demo|try (it )?free/, ctas, heads),
    contact_or_quote_form: pages.some((p) => p.form_inputs >= 2) || has(/get (a )?(free )?quote|contact us|request (a )?quote/, ctas),
    live_chat: ["intercom", "drift", "crisp", "tawk.to", "zendesk", "hubspot chat", "livechat", "tidio", "freshchat", "olark"].some((t) => techSet.has(t)),
    testimonials: has(/testimonial|what (our )?clients say|reviews?\b|trusted by/, heads) || schema.has("review") || schema.has("aggregaterating"),
    faq: schema.has("faqpage") || has(/\bfaqs?\b|frequently asked/, heads),
    organization_schema: schema.has("organization") || schema.has("corporation") || schema.has("localbusiness"),
    analytics: ["google analytics", "google tag manager", "segment", "hotjar", "mixpanel", "meta pixel", "microsoft clarity", "hubspot"].some((t) => techSet.has(t)),
    booking_link: has(/calendly\.com|cal\.com|hubspot\.com\/meetings|schedule (a )?(call|meeting)|book (a )?(call|meeting)/, text, ctas) || techSet.has("calendly"),
    careers: has(/\/(careers|jobs)\b/, urls) || has(/\bcareers\b|we'?re hiring|join our team/, heads),
    portfolio: has(/\/(portfolio|our-work|work|projects)\b/, urls) || has(/\bportfolio\b|our work/, heads),
  };
}

export type SiteProfile = {
  name: string;
  domain: string;
  is_own: boolean;
  features: Record<SiteFeature, boolean>;
  tech: string[];
};

export function featureMatrixMarkdown(sites: SiteProfile[]): string {
  if (!sites.length) return "";
  const header = `| Feature | ${sites.map((s) => (s.is_own ? `**${s.name} (you)**` : s.name)).join(" | ")} |`;
  const sep = `|---|${sites.map(() => "---").join("|")}|`;
  const rows = (Object.keys(FEATURE_LABELS) as SiteFeature[]).map(
    (f) => `| ${FEATURE_LABELS[f]} | ${sites.map((s) => (s.features[f] ? "✅" : "❌")).join(" | ")} |`,
  );
  return [header, sep, ...rows].join("\n");
}

// Features most competitors show that the own site lacks, and own advantages.
export function featureGaps(sites: SiteProfile[]): { gaps: Array<{ feature: SiteFeature; label: string; competitors_with: string[] }>; advantages: SiteFeature[] } {
  const own = sites.find((s) => s.is_own);
  const rivals = sites.filter((s) => !s.is_own);
  if (!own || rivals.length === 0) return { gaps: [], advantages: [] };
  const gaps: Array<{ feature: SiteFeature; label: string; competitors_with: string[] }> = [];
  const advantages: SiteFeature[] = [];
  for (const f of Object.keys(FEATURE_LABELS) as SiteFeature[]) {
    const withIt = rivals.filter((r) => r.features[f]).map((r) => r.name);
    if (!own.features[f] && withIt.length > 0) gaps.push({ feature: f, label: FEATURE_LABELS[f], competitors_with: withIt });
    if (own.features[f] && withIt.length < rivals.length / 2) advantages.push(f);
  }
  gaps.sort((a, b) => b.competitors_with.length - a.competitors_with.length);
  return { gaps, advantages };
}

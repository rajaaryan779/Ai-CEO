// Everything the SEO bot needs to know about one page, read from its HTML.
// Pure: no network, no database (checked by lib/seo/seo.check.mjs).
import { parseHTML } from "linkedom";

export type Heading = { level: number; text: string; answer: string };
export type PageLink = { href: string; anchor: string };
export type PageFacts = {
  url: string;
  status: number;
  redirected_from: string | null;
  title: string;
  meta_description: string;
  canonical: string;
  robots: string;
  lang: string;
  viewport: boolean;
  h1: string[];
  headings: Heading[];
  paragraphs: string[];
  // Paragraphs and list items in page order. sourced: it links to another site.
  blocks: Array<{ heading: string; text: string; sourced: boolean }>;
  text: string;
  word_count: number;
  images: number;
  images_missing_alt: number;
  internal_links: PageLink[];
  external_links: PageLink[];
  schema_types: string[];
  json_ld: Array<Record<string, unknown>>;
  json_ld_errors: number;
  tables: number;
  lists: number;
  blockquotes: number;
  og_title: string;
  og_image: string;
  has_author: boolean;
  has_date: boolean;
  hreflang: string[];
};

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
export const words = (s: string) => clean(s).split(" ").filter(Boolean);
export const bareHost = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

// Same page regardless of www, trailing slash, hash or tracking parameters.
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|gclid|fbclid|ref$)/i.test(k)) u.searchParams.delete(k);
    return `${bareHost(url)}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

const TEMPLATE_PART = /(?:^|[\s_-])(?:cookie|consent|gdpr|footer|mega-?menu|sidebar|popup|modal|comments?-area|related-posts?)/i;
const QUESTION = /^(how|what|why|when|where|which|who|can|could|does|do|is|are|should|will)\b/i;
export const isQuestion = (t: string) => t.trim().endsWith("?") || (QUESTION.test(t.trim()) && words(t).length >= 4);

function typesIn(items: unknown[], out: Set<string>, depth = 0) {
  if (depth > 5) return;
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    for (const t of Array.isArray(o["@type"]) ? o["@type"] : [o["@type"]]) if (typeof t === "string") out.add(t);
    for (const v of Object.values(o)) if (v && typeof v === "object") typesIn(Array.isArray(v) ? v : [v], out, depth + 1);
  }
}

export function parsePage(
  url: string,
  html: string,
  opts: { status?: number; xRobots?: string; redirectedFrom?: string | null } = {},
): PageFacts {
  // A draft is an HTML fragment; wrap it so the parser has a body.
  const { document } = parseHTML(/<html[\s>]/i.test(html) ? html : `<html><head></head><body>${html}</body></html>`);
  const attr = (sel: string, name: string) => clean(document.querySelector(sel)?.getAttribute(name));

  const json_ld: Array<Record<string, unknown>> = [];
  let json_ld_errors = 0;
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(s.textContent ?? "") as unknown;
      for (const it of Array.isArray(parsed) ? parsed : [parsed]) if (it && typeof it === "object") json_ld.push(it as Record<string, unknown>);
    } catch {
      json_ld_errors++;
    }
  }
  const types = new Set<string>();
  typesIn(json_ld, types);

  const host = bareHost(url);
  const internal_links: PageLink[] = [];
  const external_links: PageLink[] = [];
  for (const a of document.querySelectorAll("a[href]")) {
    try {
      const u = new URL(a.getAttribute("href") ?? "", url);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      const link = { href: u.toString(), anchor: clean(a.textContent) || clean(a.getAttribute("aria-label")) || clean(a.querySelector("img")?.getAttribute("alt")) };
      (bareHost(link.href) === host ? internal_links : external_links).push(link);
    } catch {
      // not a URL
    }
  }

  // Lazy-loading plugins repeat each image inside <noscript>; count it once.
  for (const el of document.querySelectorAll("script, style, noscript, template, svg")) el.remove();
  const imgs = [...document.querySelectorAll("img")];
  const has_author = Boolean(
    document.querySelector('[rel="author"], meta[name="author"], [itemprop="author"], .author, .byline') || types.has("Person"),
  );
  const has_date = Boolean(
    document.querySelector('time, meta[property="article:published_time"], meta[property="article:modified_time"]') ||
      /"date(Published|Modified)"/.test(JSON.stringify(json_ld)),
  );
  for (const el of document.querySelectorAll("nav, footer, aside, [role=navigation]")) el.remove();
  // A site header is navigation; an article's own <header> holds its H1.
  for (const el of document.querySelectorAll("header")) if (!el.querySelector("h1")) el.remove();
  // Many themes build these from plain divs. Never drop a wrapper that holds the real content.
  const total = (document.body?.textContent ?? "").length;
  for (const el of document.querySelectorAll("div[class], div[id], section[class], section[id]")) {
    if (!TEMPLATE_PART.test(`${el.getAttribute("class") ?? ""} ${el.getAttribute("id") ?? ""}`)) continue;
    if (el.querySelector("h1, main, article") || (el.textContent ?? "").length > total / 2) continue;
    el.remove();
  }

  const headings: Heading[] = [];
  const paragraphs: string[] = [];
  const blocks: PageFacts["blocks"] = [];
  for (const el of document.querySelectorAll("h1, h2, h3, h4, summary, p, li")) {
    const text = clean(el.textContent);
    if (!text) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === "p" || tag === "li") {
      if (tag === "p") paragraphs.push(text);
      const last = headings.at(-1);
      // A list item that wraps paragraphs or another list is read through its parts, and one
      // that is only a link belongs to a menu or a table of contents.
      if (tag === "p" || !(el.querySelector("p, li") || clean(el.querySelector("a[href]")?.textContent) === text)) blocks.push({ heading: last?.text ?? "", text, sourced: [...el.querySelectorAll("a[href]")].some((a) => { const h = a.getAttribute("href") ?? ""; return /^https?:/i.test(h) && bareHost(h) !== host; }) });
      if (last && !last.answer && tag === "p") last.answer = text;
    } else headings.push({ level: tag === "summary" ? 3 : Number(tag[1]), text, answer: "" });
  }
  // Text of neighbouring blocks must not run together ("CostThe price").
  for (const el of document.querySelectorAll("h1, h2, h3, h4, h5, p, li, td, th, div, summary, br")) el.append(" ");
  const text = clean(document.body?.textContent);

  return {
    url,
    status: opts.status ?? 200,
    redirected_from: opts.redirectedFrom ?? null,
    title: clean(document.querySelector("title")?.textContent),
    meta_description: attr('meta[name="description"]', "content"),
    canonical: attr('link[rel="canonical"]', "href"),
    robots: `${attr('meta[name="robots"]', "content")} ${opts.xRobots ?? ""}`.trim().toLowerCase(),
    lang: clean(document.documentElement?.getAttribute("lang")),
    viewport: Boolean(document.querySelector('meta[name="viewport"]')),
    h1: headings.filter((h) => h.level === 1).map((h) => h.text),
    headings,
    paragraphs,
    blocks,
    text,
    word_count: words(text).length,
    images: imgs.length,
    images_missing_alt: imgs.filter((i) => i.getAttribute("alt") === null).length,
    internal_links,
    external_links,
    schema_types: [...types],
    json_ld,
    json_ld_errors,
    tables: document.querySelectorAll("table").length,
    lists: document.querySelectorAll("ul, ol").length,
    blockquotes: document.querySelectorAll("blockquote").length,
    og_title: attr('meta[property="og:title"]', "content"),
    og_image: attr('meta[property="og:image"]', "content"),
    has_author,
    has_date,
    hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute("hreflang") ?? "").filter(Boolean),
  };
}

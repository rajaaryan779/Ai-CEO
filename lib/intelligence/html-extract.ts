// Page extraction for the Intelligence Bot: SEO fields (claude-seo parse_html.py
// field set), page-type signals, CTAs, tech stack, and the main content via
// mozilla/readability (Apache-2.0) on linkedom (ISC), so nav/footer/cookie
// boilerplate no longer drowns out what the page actually says.
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";
import { classifyPageType, type PageSignals, type PageType } from "./competitor-analysis.ts";
import { detectTech, type DetectedTech } from "./tech-detect.ts";

export type ExtractedPage = {
  title: string;
  meta_description: string;
  meta_robots: string;
  canonical: string;
  og: { title?: string; description?: string; type?: string; image?: string };
  json_ld: Array<Record<string, unknown>>;
  schema_types: string[];
  headings: string[];
  h1_count: number;
  main_text: string;
  word_count: number;
  links: string[];
  cta_texts: string[];
  tech: DetectedTech[];
  page_type: PageType;
  signals: PageSignals;
};

const CTA_RE = /\b(get (a |your )?(free )?(quote|demo|started|estimate|proposal)|book (a |your )?(call|demo|meeting|consultation)|request (a )?(demo|quote|callback)|contact (us|sales)|talk to (us|sales|an expert)|start (your )?(free )?trial|sign up|try (it )?(for )?free|schedule (a )?(call|demo|meeting)|hire (us|developers?)|let'?s talk|buy now|add to cart|download)\b/i;

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function collectSchemaTypes(items: unknown[], out: Set<string>, depth = 0): void {
  if (depth > 4) return;
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const t = obj["@type"];
    for (const v of Array.isArray(t) ? t : [t]) if (typeof v === "string") out.add(v);
    if (Array.isArray(obj["@graph"])) collectSchemaTypes(obj["@graph"] as unknown[], out, depth + 1);
    for (const key of ["mainEntity", "itemListElement", "address", "offers", "aggregateRating"]) {
      const child = obj[key];
      if (child) collectSchemaTypes(Array.isArray(child) ? child : [child], out, depth + 1);
    }
  }
}

export function extractPage(url: string, html: string, headers: Record<string, string> = {}): ExtractedPage {
  const { document } = parseHTML(html);
  const meta = (sel: string) => clean(document.querySelector(sel)?.getAttribute("content"));
  const origin = new URL(url).origin;

  const json_ld: Array<Record<string, unknown>> = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const parsed = JSON.parse(s.textContent ?? "") as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const it of items) {
        if (it && typeof it === "object") {
          const graph = (it as Record<string, unknown>)["@graph"];
          if (Array.isArray(graph)) json_ld.push(...(graph.filter((g) => g && typeof g === "object") as Array<Record<string, unknown>>));
          else json_ld.push(it as Record<string, unknown>);
        }
      }
    } catch {
      // invalid JSON-LD is ignored
    }
  }
  const typeSet = new Set<string>();
  collectSchemaTypes(json_ld, typeSet);
  const schema_types = [...typeSet];

  const headings = [...document.querySelectorAll("h1, h2, h3")].map((h) => clean(h.textContent)).filter(Boolean).slice(0, 25);
  const h1_count = document.querySelectorAll("h1").length;

  const scriptSrcs = [
    ...[...document.querySelectorAll("script[src]")].map((s) => s.getAttribute("src") ?? ""),
    ...[...document.querySelectorAll("link[href]")].map((l) => l.getAttribute("href") ?? ""),
  ];
  const generator = meta('meta[name="generator"]');
  const tech = detectTech({ html, scriptSrcs, generator, headers });

  const links: string[] = [];
  const seen = new Set<string>();
  const anchors = [...document.querySelectorAll("a[href]")];
  for (const a of anchors) {
    try {
      const resolved = new URL(a.getAttribute("href") ?? "", url);
      resolved.hash = "";
      if (resolved.origin !== origin) continue;
      if (/\.(png|jpe?g|gif|webp|svg|pdf|zip|css|js|xml|mp4)$/i.test(resolved.pathname)) continue;
      const norm = resolved.toString();
      if (!seen.has(norm)) {
        seen.add(norm);
        links.push(norm);
      }
    } catch {
      // ignore invalid href
    }
  }

  const cta_texts = [
    ...new Set(
      [...document.querySelectorAll("a, button, input[type=submit]")]
        .map((el) => clean(el.textContent || el.getAttribute("value")))
        .filter((t) => t.length > 0 && t.length <= 60 && CTA_RE.test(t)),
    ),
  ].slice(0, 20);

  const navLinks = document.querySelectorAll("nav a, header a").length;
  const formInputs = [...document.querySelectorAll("form input, form textarea, form select")].filter(
    (el) => !/^(hidden|submit|button|search)$/i.test(el.getAttribute("type") ?? ""),
  ).length;
  const headingText = headings.join(" ").toLowerCase();

  // Body text without chrome, for word counts (claude-seo counts the same way).
  for (const el of document.querySelectorAll("script, style, noscript, template, svg")) el.remove();
  const bodyClone = document.body?.cloneNode(true) as typeof document.body | undefined;
  for (const el of bodyClone?.querySelectorAll("nav, footer, header, aside, [role=navigation], [aria-hidden=true]") ?? []) el.remove();
  const bodyText = clean(bodyClone?.textContent);
  const word_count = bodyText ? bodyText.split(" ").length : 0;

  let main_text = "";
  try {
    const article = new Readability(document as unknown as Document, { charThreshold: 300 }).parse();
    main_text = clean(article?.textContent);
  } catch {
    // Readability can throw on unusual markup; fall back to body text
  }
  if (main_text.length < 200) main_text = bodyText;

  const lowerText = bodyText.toLowerCase();
  const signals: PageSignals = {
    url,
    title: clean(document.querySelector("title")?.textContent),
    word_count,
    has_table: document.querySelectorAll("table").length > 0,
    form_inputs: formInputs,
    has_price: /(?:[$€£₹]\s?\d[\d,.]*|\d[\d,.]*\s?(?:usd|inr|eur))\s*(?:\/\s?(?:mo|month|yr|year)|per month|one[- ]time)?/i.test(bodyText),
    has_cart_button: /\b(add to cart|buy now|add to bag)\b/i.test(lowerText),
    has_address: typeSet.has("PostalAddress") || /\b\d{1,5}\s+\w+(?:\s\w+){0,3}\s(?:street|st\.|road|rd\.|avenue|ave\.|suite|floor)\b/i.test(bodyText),
    has_map: document.querySelectorAll('iframe[src*="google.com/maps"], iframe[src*="maps.google"]').length > 0,
    has_byline_or_date: Boolean(
      document.querySelector('time[datetime], [rel="author"], meta[property="article:published_time"]') || /\bby\s+[A-Z][a-z]+\s+[A-Z][a-z]+/.test(bodyText.slice(0, 600)),
    ),
    cta_count: cta_texts.length,
    nav_link_count: navLinks,
    has_process_section: /\b(our process|how (it|we) works?|step \d|workflow)\b/.test(headingText),
    has_case_studies: /\b(case stud(y|ies)|success stor(y|ies)|our work|portfolio)\b/.test(headingText),
    schema_types,
  };

  return {
    title: signals.title,
    meta_description: meta('meta[name="description"]'),
    meta_robots: meta('meta[name="robots"]').toLowerCase(),
    canonical: clean(document.querySelector('link[rel="canonical"]')?.getAttribute("href")),
    og: {
      title: meta('meta[property="og:title"]') || undefined,
      description: meta('meta[property="og:description"]') || undefined,
      type: meta('meta[property="og:type"]') || undefined,
      image: meta('meta[property="og:image"]') || undefined,
    },
    json_ld: json_ld.slice(0, 8),
    schema_types,
    headings,
    h1_count,
    main_text: main_text.slice(0, 12_000),
    word_count,
    links,
    cta_texts,
    tech,
    page_type: classifyPageType(signals),
    signals,
  };
}

// Pricing-page extraction and diffing for track_competitor_pricing. Pure, no IO.
// Order of evidence (idea from dgtlmoon/changedetection.io's restock/price
// extractor, Apache-2.0; reimplemented): JSON-LD Offer/AggregateOffer, then
// microdata itemprop=price, then a text scan for currency + amount + optional
// billing period, naming each plan after the nearest preceding h2/h3/h4.
import { parseHTML } from "linkedom";

export type PricePlan = {
  name: string;
  price: number;
  currency: string;
  period: string | null;
  source: "json-ld" | "microdata" | "text";
};

const SYMBOL_CURRENCY: Record<string, string> = {
  "us$": "USD", "c$": "CAD", "a$": "AUD", "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY", "rs": "INR", "rs.": "INR",
};

export function currencyCode(raw: string): string {
  const k = raw.trim().toLowerCase();
  return SYMBOL_CURRENCY[k] ?? raw.trim().toUpperCase();
}

// "1,299.00" -> 1299, "1.299,00" -> 1299, "9,99" -> 9.99, "1 299" -> 1299.
export function parsePriceNumber(raw: string | number): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw).replace(/[\s  ']/g, "").replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? "," : ".";
    const parts = s.split(sep);
    // One separator followed by 1-2 digits is a decimal mark; otherwise thousands.
    if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2) s = parts.join(".");
    else s = parts.join("");
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function normalizePeriod(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const r = raw.toLowerCase();
  const unit = /\b(user|seat|member|editor|agent)s?\b/.test(r) ? "user" : null;
  const time = /\b(mo|mos|month|monthly)\b/.test(r) ? "month" : /\b(yr|yrs|year|annual|annually|yearly)\b/.test(r) ? "year" : null;
  if (unit && time) return `${unit}/${time}`;
  return unit ?? time;
}

const CLEAN = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function walkJsonLd(node: unknown, parentName: string, out: PricePlan[], depth = 0): void {
  if (depth > 6 || !node) return;
  if (Array.isArray(node)) {
    for (const n of node) walkJsonLd(n, parentName, out, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  const types = (Array.isArray(o["@type"]) ? o["@type"] : [o["@type"]]).filter((t): t is string => typeof t === "string");
  const name = typeof o.name === "string" ? CLEAN(o.name) : parentName;
  if (types.some((t) => t === "Offer" || t === "AggregateOffer")) {
    const currency = currencyCode(String(o.priceCurrency ?? (o.priceSpecification as Record<string, unknown> | undefined)?.priceCurrency ?? "USD"));
    const spec = o.priceSpecification as Record<string, unknown> | undefined;
    const period = normalizePeriod(String(spec?.unitText ?? spec?.referenceQuantity ?? o.unitText ?? "")) ?? null;
    const amounts: Array<[string, unknown]> = types.includes("AggregateOffer")
      ? [[`${name} (low)`, o.lowPrice], [`${name} (high)`, o.highPrice]]
      : [[name, o.price ?? spec?.price]];
    for (const [n, v] of amounts) {
      const price = v == null ? null : parsePriceNumber(v as string | number);
      if (price != null) out.push({ name: n || "Offer", price, currency, period, source: "json-ld" });
    }
  }
  for (const key of ["@graph", "offers", "mainEntity", "itemListElement", "item", "hasOfferCatalog", "itemOffered"]) {
    if (o[key]) walkJsonLd(o[key], name, out, depth + 1);
  }
}

const AMOUNT = String.raw`(\d{1,3}(?:[,.\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
const SYMBOL = String.raw`(US\$|C\$|A\$|\$|€|£|₹|¥|\bRs\.?)`;
const ISO = String.raw`(USD|EUR|GBP|INR|CAD|AUD|JPY)`;
const PERIOD = String.raw`(?:\s*(?:\/|per|a|an|each)\s*(mo|mos|month|monthly|yr|year|annually|user|seat|member|editor|agent)s?\b(?:\s*(?:\/|per)\s*(mo|month|yr|year|user|seat|member))?)?`;
const PRICE_RE = new RegExp(
  `(?:${SYMBOL}\\s?${AMOUNT}|${ISO}\\s?${AMOUNT}|${AMOUNT}\\s?${ISO}\\b|${AMOUNT}\\s?(€|£|₹))${PERIOD}`,
  "gi",
);

// Strips the page to lines of text, marking h2/h3/h4 as "## heading".
export function linearizeHtml(html: string): string[] {
  const text = html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/gi, (_m, inner: string) => `\n## ${inner.replace(/<[^>]+>/g, " ")}\n`)
    .replace(/<\/?(p|div|li|ul|ol|section|article|tr|td|th|table|br|span|h1|h5|h6|header|footer|button|a|strong|b|sup|sub)\b[^>]*>/gi, (m) =>
      /^<\/?(span|strong|b|sup|sub|a)\b/i.test(m) ? " " : "\n",
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&euro;/gi, "€")
    .replace(/&pound;/gi, "£")
    .replace(/&#36;|&dollar;/gi, "$")
    .replace(/&#8377;/g, "₹");
  return text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function extractPricesFromText(lines: string[]): PricePlan[] {
  const out: PricePlan[] = [];
  let heading = "";
  const toPlan = (m: RegExpMatchArray, name: string): PricePlan | null => {
    const price = parsePriceNumber(m[2] ?? m[4] ?? m[5] ?? m[7]);
    if (price == null || price > 1_000_000) return null;
    const period = normalizePeriod([m[9], m[10]].filter(Boolean).join(" "));
    return { name: name || "(unnamed plan)", price, currency: currencyCode(m[1] ?? m[3] ?? m[6] ?? m[8]), period, source: "text" };
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("## ")) {
      heading = line.slice(3).trim().slice(0, 80);
      // A heading that carries its price ("Pro, $79 /mo"): the plan is the text
      // before the price. Long headings with a price are FAQ questions, not plans.
      const m = [...heading.matchAll(PRICE_RE)][0];
      if (m && m.index! <= 40) {
        heading = heading.slice(0, m.index).replace(/[\s,:;\-–—|]+$/, "").trim() || heading;
        const p = toPlan(m, heading);
        if (p) out.push(p);
      }
      continue;
    }
    // Pricing cards use short lines; sentences ("buy 1 TB more for $50/month") are prose.
    if (line.length > 50) continue;
    // A period often sits on the next line ("$12" / "per user/month").
    const probe = `${line} ${(lines[i + 1] ?? "").length <= 40 && !(lines[i + 1] ?? "").startsWith("## ") ? lines[i + 1] ?? "" : ""}`;
    for (const m of probe.matchAll(PRICE_RE)) {
      if (m.index! >= line.length) break;
      const p = toPlan(m, heading);
      if (p) out.push(p);
    }
  }
  return out;
}

export function dedupePlans(plans: PricePlan[], max = 40): PricePlan[] {
  const seen = new Set<string>();
  const out: PricePlan[] = [];
  for (const p of plans) {
    const k = `${p.name.toLowerCase()}|${p.price}|${p.currency}|${p.period ?? ""}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

// Section headings that are not plan names ("Plans and features", "Compare plans").
const GENERIC_HEADING = /^(all |our )?(plans?|pricing|prices|features?|compare( plans)?|comparison|plan comparison|faq|frequently asked questions)(\s*(and|&)\s*(features?|pricing|plans?))?$/i;

// A comparison table repeats each plan's price under the table's own heading. Drop a row
// named after a generic heading when a real plan already has that price and period.
export function dropComparisonEchoes(plans: PricePlan[]): PricePlan[] {
  const real = plans.filter((p) => !GENERIC_HEADING.test(p.name.trim()));
  const key = (p: PricePlan) => `${p.price}|${p.currency}|${p.period ?? ""}`;
  const realKeys = new Set(real.map(key));
  return plans.filter((p) => !GENERIC_HEADING.test(p.name.trim()) || !realKeys.has(key(p)));
}

// Structured data wins when present; the text scan runs only without it.
export function extractPricing(html: string): { plans: PricePlan[]; method: "json-ld" | "microdata" | "text" | "none" } {
  const { document } = parseHTML(html);
  const ld: PricePlan[] = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      walkJsonLd(JSON.parse(s.textContent ?? ""), "", ld);
    } catch {
      // invalid JSON-LD block: skip
    }
  }
  if (ld.length) return { plans: dedupePlans(ld), method: "json-ld" };

  const micro: PricePlan[] = [];
  for (const el of document.querySelectorAll('[itemprop="price"]')) {
    const price = parsePriceNumber(el.getAttribute("content") ?? el.textContent ?? "");
    if (price == null) continue;
    const scope = el.closest("[itemscope]");
    const cur = scope?.querySelector('[itemprop="priceCurrency"]');
    const nm = scope?.querySelector('[itemprop="name"]');
    micro.push({
      name: CLEAN(nm?.getAttribute("content") ?? nm?.textContent) || "Offer",
      price,
      currency: currencyCode(cur?.getAttribute("content") ?? cur?.textContent ?? "USD"),
      period: null,
      source: "microdata",
    });
  }
  if (micro.length) return { plans: dedupePlans(micro), method: "microdata" };

  const text = dropComparisonEchoes(dedupePlans(extractPricesFromText(linearizeHtml(html))));
  return { plans: text, method: text.length ? "text" : "none" };
}

// A path segment that names a plans page ("/pricing", "/en/plans-and-pricing"),
// not a product that merely contains the word ("/pricing-intelligence").
const PRICING_SEGMENT = /^(pricing|plans|prices|plans-(and-)?pricing|pricing-(and-)?plans)(\.[a-z]{2,5})?$/i;
export function looksLikePricingPath(pathname: string): boolean {
  return pathname.split("/").some((seg) => PRICING_SEGMENT.test(seg));
}

// Same-site links whose path or text says pricing/plans, best first.
export function findPricingLinks(html: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const host = base.hostname.replace(/^www\./, "");
  const out: Array<{ url: string; score: number }> = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1];
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const textSaysPricing = /^(pricing|plans|plans (&|and) pricing|pricing (&|and) plans)$/i.test(text);
    if (!textSaysPricing && !/pricing|plans/i.test(href)) continue;
    try {
      const u = new URL(href, base);
      if (!textSaysPricing && !looksLikePricingPath(u.pathname)) continue;
      if (u.hostname.replace(/^www\./, "") !== host || !/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      out.push({ url: u.toString(), score: (/\/pricing\/?$/i.test(u.pathname) ? 0 : /\/plans\/?$/i.test(u.pathname) ? 1 : 2) + u.pathname.length / 1000 });
    } catch {
      // bad href
    }
  }
  return [...new Set(out.sort((a, b) => a.score - b.score).map((x) => x.url))].slice(0, 5);
}

export type PriceDiff = {
  added: PricePlan[];
  removed: PricePlan[];
  changed: Array<{ name: string; period: string | null; currency: string; from: number; to: number; pct: number }>;
};

const planKey = (p: PricePlan) => `${p.name.toLowerCase()}|${p.period ?? ""}|${p.currency}`;

// Plans keyed by name + period + currency; with several amounts under one key
// (monthly/annual toggles), the lowest is compared.
export function diffPricing(prev: PricePlan[], next: PricePlan[]): PriceDiff {
  const index = (list: PricePlan[]) => {
    const m = new Map<string, PricePlan>();
    for (const p of list) {
      const k = planKey(p);
      const cur = m.get(k);
      if (!cur || p.price < cur.price) m.set(k, p);
    }
    return m;
  };
  const a = index(prev);
  const b = index(next);
  const diff: PriceDiff = { added: [], removed: [], changed: [] };
  for (const [k, p] of b) {
    const old = a.get(k);
    if (!old) diff.added.push(p);
    else if (old.price !== p.price) {
      const pct = old.price === 0 ? 100 : Math.round(((p.price - old.price) / old.price) * 1000) / 10;
      diff.changed.push({ name: p.name, period: p.period, currency: p.currency, from: old.price, to: p.price, pct });
    }
  }
  for (const [k, p] of a) if (!b.has(k)) diff.removed.push(p);
  return diff;
}

export type WaybackCapture = { timestamp: string; original: string; digest: string };

// CDX JSON: first row is the header (["timestamp","original","digest"]).
export function parseWaybackCdx(body: unknown): WaybackCapture[] {
  if (!Array.isArray(body) || body.length < 2) return [];
  const [header, ...rows] = body as unknown[][];
  const col = (name: string) => (Array.isArray(header) ? header.indexOf(name) : -1);
  const [ti, oi, di] = [col("timestamp"), col("original"), col("digest")];
  if (ti < 0 || oi < 0) return [];
  return rows
    .filter((r) => Array.isArray(r) && /^\d{14}$/.test(String(r[ti])))
    .map((r) => ({ timestamp: String(r[ti]), original: String(r[oi]), digest: di >= 0 ? String(r[di]) : "" }));
}

// Up to `n` captures spread evenly from oldest to newest (always both ends).
export function pickEvenly<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  if (n <= 1) return [list[list.length - 1]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(list[Math.round((i * (list.length - 1)) / (n - 1))]);
  return [...new Set(out)];
}

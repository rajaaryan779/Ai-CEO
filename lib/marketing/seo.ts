// Pure SEO rules for Marketing's articles (no network, no database), checked by
// seo.check.mjs. The model writes; these make sure every article can rank and
// can turn a reader into a lead.
import { z } from "zod";

export const ArticleDraft = z.object({
  title: z.string().min(5).max(120),
  seo_title: z.string().min(5).max(120),
  meta_description: z.string().min(20).max(400),
  slug: z.string().max(120).optional(),
  html: z.string().min(200),
});
export type ArticleDraft = z.infer<typeof ArticleDraft>;

// Google shows about 60 characters of a title and 155 of a description.
export const SEO_TITLE_MAX = 60;
export const META_MAX = 155;

export function clip(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : cut.length).replace(/[\s,;:.-]+$/, "")}…`;
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 80)
    .replace(/-+$/, "");

// The model is asked for JSON; tolerate a code fence around it.
export function parseModelJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("the writer returned no JSON");
  return JSON.parse(t.slice(start, end + 1));
}

// Only the tags an article needs: anything else (scripts, iframes, event
// handlers, styles) is dropped before it can reach the website.
const ALLOWED = new Set(["h2", "h3", "p", "ul", "ol", "li", "strong", "em", "a", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "br"]);
export function cleanHtml(html: string) {
  return html
    .replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (tag, name: string, attrs: string) => {
      const n = name.toLowerCase();
      if (!ALLOWED.has(n)) return "";
      if (tag.startsWith("</")) return `</${n}>`;
      if (n !== "a") return `<${n}>`;
      const href = /href\s*=\s*["'](https?:\/\/[^"'\s<>]+|\/[^"'\s<>]*)["']/i.exec(attrs)?.[1];
      return href ? `<a href="${href}">` : "<a>";
    });
}

const origin = (site: string) => new URL(site).origin;

// Links pointing at the company's own site (absolute or root-relative).
export function internalLinks(html: string, site: string) {
  const own = origin(site).replace(/^https?:\/\/(www\.)?/, "");
  return [...html.matchAll(/<a href="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((href) => href.startsWith("/") || href.replace(/^https?:\/\/(www\.)?/, "").startsWith(own));
}

// Every article ends by asking for the lead: a link to the page the keyword is
// about (when given) and to the contact page. Added in code, so no article skips it.
export function withCallToAction(html: string, opts: { site: string; productUrl?: string; productName?: string }) {
  const contact = `${origin(opts.site)}/contact/`;
  if (html.includes(`href="${contact}"`)) return html;
  // Wording promises nothing the company hasn't published (no free call, no demo, no price).
  const product = opts.productUrl ? `<a href="${opts.productUrl}">Learn more about ${opts.productName ?? "the solution"}</a>, or ` : "";
  return (
    `${html.trim()}\n<h2>Request a walkthrough</h2>\n` +
    `<p>${product}<a href="${contact}">get in touch</a> to see how it would fit your team.</p>`
  );
}

// A readable text version of an article for the approval card: headings on
// their own lines, list items as bullets, links as "text (url)".
export function htmlToText(html: string) {
  return html
    .replace(/<a href="([^"]+)">([\s\S]*?)<\/a>/g, "$2 ($1)")
    .replace(/<h[23]>/g, "\n\n## ")
    .replace(/<li>/g, "\n• ")
    .replace(/<br>|<\/p>|<\/h[23]>|<\/[uo]l>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const wordCount = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

// The page a refresh plan reads must be a public https page, not this server's network.
export function isPublicHttpsUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":") || h.startsWith("[")) return false;
    return h.includes(".");
  } catch {
    return false;
  }
}

// What a refresh plan needs from an existing page: its SEO frame and a text sample.
export function pageOutline(html: string, url: string) {
  const text = (re: RegExp) => re.exec(html)?.[1]?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() ?? null;
  const all = (re: RegExp) => [...html.matchAll(re)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const body = html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    title: text(/<title[^>]*>([\s\S]*?)<\/title>/i),
    meta_description: /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1] ?? null,
    h1: all(/<h1[^>]*>([\s\S]*?)<\/h1>/gi).slice(0, 3),
    h2: all(/<h2[^>]*>([\s\S]*?)<\/h2>/gi).slice(0, 25),
    internal_links: internalLinks(html.replace(/<a\s[^>]*href=['"]([^'"]+)['"][^>]*>/gi, '<a href="$1">'), url).length,
    words: body.split(" ").length,
    sample: body.slice(0, 6000),
  };
}

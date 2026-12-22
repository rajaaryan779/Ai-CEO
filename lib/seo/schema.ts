// JSON-LD built only from facts on the page and in the company profile. Nothing is
// invented: a field with no source is left out. Pure (lib/seo/seo.check.mjs).
import { isQuestion, words, type PageFacts } from "./page.ts";

export type Org = { name: string; url: string; description?: string };
type Node = Record<string, unknown>;

export function faqFrom(p: Pick<PageFacts, "headings">): Array<{ q: string; a: string }> {
  return p.headings
    .filter((h) => h.level > 1 && isQuestion(h.text) && words(h.answer).length >= 5)
    .slice(0, 10)
    .map((h) => ({ q: h.text, a: h.answer }));
}

export const faqSchema = (faq: Array<{ q: string; a: string }>): Node => ({
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function buildSchema(p: PageFacts, org: Org, kind: "article" | "service" | "page"): { graph: Node[]; skipped: string[] } {
  const origin = new URL(org.url).origin;
  const orgId = `${origin}/#organization`;
  const has = (t: string) => p.schema_types.includes(t);
  const graph: Node[] = [];
  const skipped: string[] = [];
  const add = (types: string[], node: Node) => (types.some(has) ? skipped.push(String(node["@type"])) : graph.push(node));

  add(["Organization", "Corporation", "LocalBusiness", "ProfessionalService"], { "@type": "Organization", "@id": orgId, name: org.name, url: origin, ...(org.description ? { description: org.description } : {}) });
  const name = p.h1[0] || p.title;
  const base = { url: p.url, ...(p.meta_description ? { description: p.meta_description } : {}) };
  if (kind === "article") {
    add(["Article", "BlogPosting", "NewsArticle"], { "@type": "Article", headline: name.slice(0, 110), ...base, mainEntityOfPage: p.url, ...(p.og_image ? { image: p.og_image } : {}), publisher: { "@id": orgId } });
  } else if (kind === "service") {
    add(["Service", "Product", "SoftwareApplication"], { "@type": "Service", name, ...base, provider: { "@id": orgId } });
  } else add(["WebPage"], { "@type": "WebPage", name, ...base, publisher: { "@id": orgId } });

  const parts = new URL(p.url).pathname.split("/").filter(Boolean);
  if (parts.length) {
    add(["BreadcrumbList"], {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
        ...parts.map((s, i) => ({ "@type": "ListItem", position: i + 2, name: i === parts.length - 1 ? name : title(s), item: `${origin}/${parts.slice(0, i + 1).join("/")}/` })),
      ],
    });
  }
  const faq = faqFrom(p);
  if (faq.length >= 2) add(["FAQPage"], faqSchema(faq));
  return { graph, skipped };
}

const REQUIRED: Record<string, string[]> = {
  Organization: ["name", "url"],
  Article: ["headline"],
  Service: ["name"],
  WebPage: ["name"],
  FAQPage: ["mainEntity"],
  BreadcrumbList: ["itemListElement"],
};

export function schemaProblems(graph: Node[]): string[] {
  return graph.flatMap((n) => (REQUIRED[String(n["@type"])] ?? []).filter((k) => !n[k] || (Array.isArray(n[k]) && !(n[k] as unknown[]).length)).map((k) => `${n["@type"]} is missing ${k}`));
}

// "<" is escaped so text can never close the script tag.
export const jsonLdScript = (graph: Node[]) =>
  `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...(graph.length === 1 ? graph[0] : { "@graph": graph }) }).replace(/</g, "\\u003c")}</script>`;

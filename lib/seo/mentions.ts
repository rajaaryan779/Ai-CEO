// Where a brand is talked about outside its own site. AI answers lean on these places. The
// list of places follows zubair-trabzada/geo-seo-claude and AgriciDaniel/claude-seo (both
// MIT); unlike those, every place is really checked, and "could not check" is never "absent".
import { bareHost } from "./page.ts";
import { fetchText } from "./fetch.ts";

export type Place = { id: string; name: string; site: string; own: RegExp | null; next: string };
// Order: how often published studies find the place behind AI answers, strongest first.
export const PLACES: Place[] = [
  { id: "youtube", name: "YouTube", site: "youtube.com", own: /youtube\.com\/(?:@|c\/|channel\/|user\/)/, next: "Publish short product demos with the company name in the title and description." },
  { id: "reddit", name: "Reddit", site: "reddit.com", own: null, next: "Answer real questions in your industry's subreddits, and say who you are." },
  { id: "linkedin", name: "LinkedIn", site: "linkedin.com", own: /linkedin\.com\/company\//, next: "Complete the company page and post from the founders' profiles." },
  { id: "quora", name: "Quora", site: "quora.com", own: null, next: "Answer the buying questions in your field with facts, not adverts." },
  { id: "trustpilot", name: "Trustpilot", site: "trustpilot.com", own: /trustpilot\.com\/review\//, next: "Claim the profile and ask recent customers for a review." },
  { id: "g2", name: "G2", site: "g2.com", own: /g2\.com\/products\//, next: "List the product and collect reviews." },
  { id: "clutch", name: "Clutch", site: "clutch.co", own: /clutch\.co\/profile\//, next: "Create a profile and ask clients for a verified review." },
  { id: "crunchbase", name: "Crunchbase", site: "crunchbase.com", own: /crunchbase\.com\/organization\//, next: "Create the organization page with founders, location and website." },
  { id: "github", name: "GitHub", site: "github.com", own: null, next: "Publish a useful open-source sample or SDK." },
  { id: "medium", name: "Medium", site: "medium.com", own: null, next: "Republish useful articles with a link to the original." },
];

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
// Search engines ignore quotes and site: at times, so each result must prove itself.
export function realMentions<T extends { url: string; title: string; snippet?: string }>(results: T[], site: string, names: string[]): T[] {
  const wanted = names.map(squash).filter((n) => n.length > 2);
  return results.filter((r) => {
    const h = bareHost(r.url);
    if (h !== site && !h.endsWith(`.${site}`)) return false;
    // Whole words, so "Oye" does not match "Oyelabs" and "Base" does not match "Basecamp".
    const text = ` ${`${r.title} ${r.snippet ?? ""} ${decodeURIComponent(r.url.replace(/%(?![\da-f]{2})/gi, ""))}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    return names.some((n) => text.includes(` ${n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `)) || wanted.some((n) => text.includes(` ${n} `));
  });
}

async function json(url: string): Promise<unknown> {
  const r = await fetchText(url);
  if (!r) throw new Error("no answer");
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  return JSON.parse(r.body);
}

// The Wikidata entry whose official website is ours. A matching name alone is not enough:
// "Basecamp" also finds a mountaineering term.
export async function wikidataEntry(names: string[], host: string): Promise<{ id: string; label: string } | null> {
  const ids = new Map<string, string>();
  for (const n of names) {
    const d = (await json(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(n)}&language=en&format=json&limit=7`)) as { search?: Array<{ id: string; label?: string }> };
    for (const e of d.search ?? []) ids.set(e.id, e.label ?? e.id);
  }
  if (!ids.size) return null;
  const d = (await json(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${[...ids.keys()].slice(0, 20).join("|")}&props=claims&format=json`)) as {
    entities?: Record<string, { claims?: { P856?: Array<{ mainsnak?: { datavalue?: { value?: unknown } } }> } }>;
  };
  for (const [id, e] of Object.entries(d.entities ?? {})) {
    if (e.claims?.P856?.some((c) => { const v = c.mainsnak?.datavalue?.value; return typeof v === "string" && bareHost(v) === host; })) return { id, label: ids.get(id) ?? id };
  }
  return null;
}

// Wikipedia articles that name the brand; an article with the brand as its title comes first.
export async function wikipediaPages(name: string): Promise<Array<{ title: string; url: string; about: boolean }>> {
  const d = (await json(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`"${name}"`)}&srlimit=5&format=json`)) as { query?: { search?: Array<{ title: string }> } };
  return (d.query?.search ?? [])
    .map(({ title }) => ({ title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`, about: squash(title.replace(/\(.*\)/, "")) === squash(name) }))
    .sort((a, b) => Number(b.about) - Number(a.about));
}

// Our pages in Common Crawl's newest crawl, the public web copy many models are trained on.
export async function commonCrawlPages(host: string): Promise<{ crawl: string; pages: number; capped: boolean }> {
  const [latest] = (await json("https://index.commoncrawl.org/collinfo.json")) as Array<{ name: string; "cdx-api": string }>;
  const r = await fetchText(`${latest["cdx-api"]}?url=${encodeURIComponent(host)}&matchType=domain&output=json&fl=url&limit=500`);
  if (!r) throw new Error("no answer");
  // The index answers 404 when it holds nothing for the site.
  if (r.status !== 200 && r.status !== 404) throw new Error(`HTTP ${r.status}`);
  const n = r.status === 404 ? 0 : new Set(r.body.split("\n").filter((l) => l.startsWith("{"))).size;
  return { crawl: latest.name, pages: n, capped: n >= 500 };
}

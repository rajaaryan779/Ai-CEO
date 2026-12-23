// Competitor analysis run for the Intelligence Bot (`analyze_competitors`).
// Method follows claude-seo's competitor workflow (seo-content-brief, seo-sxo,
// seo-competitor-pages): discover direct competitors from the SERP with the
// aggregator/utility exclusion list, crawl each site, classify page types,
// measure on-page SEO and content quality, build a feature matrix and gaps.
// Every number and checkmark is computed here; the model only writes the
// strategic read on top of these facts.
import { crawlWebsite, type CrawlSummary, type CrawledPage } from "./crawler.ts";
import { webSearch, type WebSearchResult } from "./web-search.ts";
import {
  contentQuality,
  detectSiteFeatures,
  discoverCompetitors,
  featureGaps,
  featureMatrixMarkdown,
  FEATURE_LABELS,
  hostOf,
  onPageSeoChecks,
  serpConsensus,
  type PageType,
  type SiteProfile,
} from "./competitor-analysis.ts";

export type CompetitorInput = { name?: string; url: string };

export type SiteReport = SiteProfile & {
  url: string;
  status: "ok" | "unreachable";
  pages_crawled: number;
  pages_blocked: number;
  robots: CrawlSummary["robots"];
  avg_word_count: number;
  page_types: Partial<Record<PageType, number>>;
  schema_types: string[];
  ctas: string[];
  home: { title: string; meta_description: string; headings: string[]; seo_score: number; seo_issues: string[] } | null;
  content: { overall: number; flesch: number | null; flags: string[]; tokens: number } | null;
  home_text: string;
  /** The homepage in the shared snapshot format, used as the monitoring baseline. */
  home_snapshot: string;
};

export type SerpEntry = { rank: number; title: string; url: string; domain: string; excluded: string | null; page_type: PageType | null; word_count: number | null };

export type CompetitorAnalysis = {
  generated_at: string;
  keyword: string | null;
  search_provider: string | null;
  search_cost_usd: number;
  own: SiteReport | null;
  competitors: SiteReport[];
  serp: { entries: SerpEntry[]; consensus: ReturnType<typeof serpConsensus> } | null;
  gaps: ReturnType<typeof featureGaps>;
  thin_landscape: boolean;
  limitations: string[];
};

export function normalizeSiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    u.protocol = "https:";
    return `${u.origin}/`;
  } catch {
    return null;
  }
}

const brandFromDomain = (domain: string) => {
  const base = domain.split(".")[0] ?? domain;
  return base.charAt(0).toUpperCase() + base.slice(1);
};

export function summarizeSite(name: string, url: string, isOwn: boolean, crawl: CrawlSummary | null): SiteReport {
  const domain = hostOf(url);
  const ok: CrawledPage[] = crawl?.pages.filter((p) => p.status === "ok") ?? [];
  const tech = crawl?.tech ?? [];
  const pages = ok.map((p) => ({
    url: p.url,
    title: p.title ?? "",
    headings: p.headings ?? [],
    text: p.text_excerpt ?? "",
    schema_types: p.schema_types ?? [],
    page_type: p.page_type ?? "blog",
    cta_texts: p.cta_texts ?? [],
    form_inputs: p.form_inputs ?? 0,
  }));
  const home = ok[0];
  const homeSeo = home
    ? onPageSeoChecks({
        url: home.url,
        title: home.title ?? "",
        meta_description: home.meta_description ?? "",
        h1_count: home.h1_count ?? 0,
        word_count: home.word_count ?? 0,
        schema_types: home.schema_types ?? [],
        page_type: home.page_type ?? "landing",
        is_homepage: true,
      })
    : null;
  const corpus = ok.slice(0, 4).map((p) => p.text_excerpt ?? "").join("\n\n");
  const quality = corpus ? contentQuality(corpus) : null;
  const pageTypes: Partial<Record<PageType, number>> = {};
  for (const p of ok) if (p.page_type) pageTypes[p.page_type] = (pageTypes[p.page_type] ?? 0) + 1;
  return {
    name,
    domain,
    url,
    is_own: isOwn,
    status: ok.length ? "ok" : "unreachable",
    pages_crawled: ok.length,
    pages_blocked: crawl?.pages_blocked ?? 0,
    robots: crawl?.robots ?? "unreachable",
    tech,
    features: detectSiteFeatures(pages, tech),
    avg_word_count: ok.length ? Math.round(ok.reduce((n, p) => n + (p.word_count ?? 0), 0) / ok.length) : 0,
    page_types: pageTypes,
    schema_types: [...new Set(ok.flatMap((p) => p.schema_types ?? []))].slice(0, 15),
    ctas: [...new Set(ok.flatMap((p) => p.cta_texts ?? []))].slice(0, 6),
    home: home
      ? {
          title: home.title ?? "",
          meta_description: home.meta_description ?? "",
          headings: (home.headings ?? []).slice(0, 10),
          seo_score: homeSeo!.score,
          seo_issues: homeSeo!.checks.filter((c) => !c.ok).map((c) => c.detail),
        }
      : null,
    content: quality ? { overall: quality.overall, flesch: quality.flesch_reading_ease, flags: quality.flags, tokens: quality.tokens } : null,
    home_text: (home?.text_excerpt ?? "").slice(0, 1500),
    home_snapshot: home ? pageSnapshotText(home) : "",
  };
}

// What a page says, in a stable text form for hashing and diffing. Shared by
// analyze_competitors (baseline) and monitor_competitors (later checks).
export function pageSnapshotText(p: CrawledPage): string {
  return [`Title: ${p.title ?? ""}`, `Headings: ${(p.headings ?? []).join(" | ")}`, `CTAs: ${(p.cta_texts ?? []).join(" | ")}`, "", p.text_excerpt ?? ""].join("\n");
}

export async function runCompetitorAnalysis(opts: {
  keyword?: string;
  competitors?: CompetitorInput[];
  ownUrl?: string | null;
  maxCompetitors?: number;
  maxPagesPerSite?: number;
}): Promise<CompetitorAnalysis> {
  const maxCompetitors = Math.min(5, Math.max(1, opts.maxCompetitors ?? 4));
  const maxPages = Math.min(8, Math.max(1, opts.maxPagesPerSite ?? 5));
  const ownUrl = opts.ownUrl ? normalizeSiteUrl(opts.ownUrl) : null;
  const ownDomains = ownUrl ? [hostOf(ownUrl)] : [];
  const limitations: string[] = [];

  // 1. Competitors named by the task come first.
  const chosen = new Map<string, CompetitorInput>();
  for (const c of opts.competitors ?? []) {
    const url = normalizeSiteUrl(c.url);
    if (!url || ownDomains.includes(hostOf(url))) continue;
    if (!chosen.has(hostOf(url)) && chosen.size < maxCompetitors) chosen.set(hostOf(url), { name: c.name?.trim() || brandFromDomain(hostOf(url)), url });
  }

  // 2. SERP discovery + landscape for the keyword.
  let serp: CompetitorAnalysis["serp"] = null;
  let searchProvider: string | null = null;
  let searchCost = 0;
  let thin = false;
  if (opts.keyword?.trim()) {
    const res = await webSearch({ query: opts.keyword.trim(), maxResults: 10, allowLlmSearch: true });
    searchProvider = res.provider;
    searchCost = res.cost_usd;
    if (res.results.length === 0) {
      limitations.push(`Web search returned no results (${res.errors.join("; ") || "no provider configured"}). Configure SERPER_API_KEY, BRAVE_SEARCH_API_KEY, TAVILY_API_KEY or SEARXNG_URL for reliable discovery.`);
    }
    const discovered = discoverCompetitors(res.results, ownDomains, maxCompetitors);
    thin = res.results.length > 0 && discovered.thin_landscape;
    for (const c of discovered.competitors) {
      if (chosen.size >= maxCompetitors) break;
      if (!chosen.has(c.domain)) chosen.set(c.domain, { name: brandFromDomain(c.domain), url: `https://${c.domain}/` });
    }
    // Page type of each top organic result (one fetch each) for SERP consensus.
    const top: WebSearchResult[] = res.results.slice(0, 6);
    const typed = await Promise.all(
      top.map((r) => crawlWebsite({ url: r.url, maxPages: 1, maxDepth: 0 }).catch(() => null)),
    );
    const entries: SerpEntry[] = top.map((r, i) => {
      const page = typed[i]?.pages.find((p) => p.status === "ok");
      return {
        rank: i + 1,
        title: r.title,
        url: r.url,
        domain: hostOf(r.url),
        excluded: discovered.excluded.find((e) => e.url === r.url)?.reason ?? null,
        page_type: page?.page_type ?? null,
        word_count: page?.word_count ?? null,
      };
    });
    if (entries.length) serp = { entries, consensus: serpConsensus(entries.map((e) => e.page_type).filter((t): t is PageType => Boolean(t))) };
  }
  if (chosen.size === 0) throw new Error("analyze_competitors found no competitors: pass competitors[] or a keyword that returns search results");

  // 3. Crawl own site and competitors in parallel.
  const targets: Array<{ name: string; url: string; own: boolean }> = [
    ...(ownUrl ? [{ name: "Your site", url: ownUrl, own: true }] : []),
    ...[...chosen.values()].map((c) => ({ name: c.name ?? brandFromDomain(hostOf(c.url)), url: c.url, own: false })),
  ];
  const crawls = await Promise.all(
    targets.map((t) => crawlWebsite({ url: t.url, maxPages: maxPages, maxDepth: 1 }).catch((err: Error) => {
      limitations.push(`${t.url}: ${err.message}`);
      return null;
    })),
  );
  const sites = targets.map((t, i) => summarizeSite(t.name, t.url, t.own, crawls[i]));
  for (const s of sites) {
    if (s.status === "unreachable") limitations.push(`${s.domain}: no pages could be crawled (blocked, robots, or offline); its feature row shows ❌ for unknowns.`);
    else if (s.pages_blocked) limitations.push(`${s.domain}: ${s.pages_blocked} page(s) blocked by robots.txt or anti-bot challenge.`);
  }
  if (!ownUrl) limitations.push("No company website in the business profile, so gaps against your own site are not computed.");
  limitations.push(`Feature checks read at most ${maxPages} pages per site (homepage, sitemap high-signal pages, nav links); a ❌ means "not found in crawled pages".`);

  const own = sites.find((s) => s.is_own) ?? null;
  const competitors = sites.filter((s) => !s.is_own);
  return {
    generated_at: new Date().toISOString(),
    keyword: opts.keyword?.trim() || null,
    search_provider: searchProvider,
    search_cost_usd: searchCost,
    own,
    competitors,
    serp,
    gaps: featureGaps(sites),
    thin_landscape: thin,
    limitations,
  };
}

const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : String(n));

export function competitorReportMarkdown(a: CompetitorAnalysis, ownName: string): string {
  const sites = [...(a.own ? [{ ...a.own, name: ownName }] : []), ...a.competitors];
  const lines: string[] = [];
  lines.push(`# Competitor Analysis${a.keyword ? `: "${a.keyword}"` : ""}`);
  lines.push(`_Generated ${a.generated_at.slice(0, 10)} by Intelligence Bot. Figures are measured from crawled pages, not estimated._`);
  lines.push("");
  lines.push("## Snapshot");
  lines.push("| Site | Pages crawled | Avg words/page | Homepage SEO score | Content quality | Readability (Flesch) | Key tech |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const s of sites) {
    lines.push(
      `| ${s.is_own ? `**${s.name} (you)**` : s.name} (${s.domain}) | ${s.pages_crawled} | ${s.avg_word_count} | ${s.home ? `${s.home.seo_score}/100` : "—"} | ${s.content ? `${s.content.overall}/100` : "—"} | ${pct(s.content?.flesch)} | ${s.tech.slice(0, 5).join(", ") || "—"} |`,
    );
  }
  lines.push("");
  lines.push("## Feature Matrix");
  lines.push(featureMatrixMarkdown(sites.map((s) => ({ ...s }))));
  lines.push("");
  if (a.own) {
    lines.push("## Gaps (competitors have it, you don't)");
    if (a.gaps.gaps.length === 0) lines.push("- None found in the crawled pages.");
    for (const g of a.gaps.gaps) lines.push(`- **${g.label}**: ${g.competitors_with.join(", ")}`);
    lines.push("");
    lines.push("## Your Advantages (you have it, most competitors don't)");
    if (a.gaps.advantages.length === 0) lines.push("- None found in the crawled pages.");
    for (const f of a.gaps.advantages) lines.push(`- ${FEATURE_LABELS[f]}`);
    lines.push("");
  }
  if (a.serp) {
    lines.push(`## SERP Landscape for "${a.keyword}"`);
    const c = a.serp.consensus;
    lines.push(
      c.dominant
        ? `Dominant page type: **${c.dominant}** (${c.share}% of classified results, ${c.verdict} consensus${c.verdict === "fragmented" ? ": room to differentiate" : ""}). Search provider: ${a.search_provider}.`
        : `No result pages could be classified. Search provider: ${a.search_provider}.`,
    );
    lines.push("");
    lines.push("| # | Result | Page type | Words | Note |");
    lines.push("|---|---|---|---|---|");
    for (const e of a.serp.entries) lines.push(`| ${e.rank} | [${e.title.replace(/\|/g, "/").slice(0, 70)}](${e.url}) | ${e.page_type ?? "—"} | ${e.word_count ?? "—"} | ${e.excluded ? `not a direct competitor (${e.excluded})` : ""} |`);
    if (a.thin_landscape) lines.push("\n_Thin competitive landscape: fewer than 3 direct competitors in the top results._");
    lines.push("");
  }
  lines.push("## Site Details");
  for (const s of sites) {
    lines.push(`### ${s.is_own ? `${s.name} (you)` : s.name} — ${s.url}`);
    if (!s.home) {
      lines.push("- Could not be crawled.");
      continue;
    }
    lines.push(`- **Title:** ${s.home.title || "(missing)"}`);
    lines.push(`- **Meta description:** ${s.home.meta_description || "(missing)"}`);
    lines.push(`- **Homepage headings:** ${s.home.headings.join(" | ") || "—"}`);
    lines.push(`- **CTAs:** ${s.ctas.join(" | ") || "none detected"}`);
    lines.push(`- **Page types crawled:** ${Object.entries(s.page_types).map(([t, n]) => `${t} ×${n}`).join(", ") || "—"}`);
    lines.push(`- **Structured data:** ${s.schema_types.join(", ") || "none"}`);
    if (s.home.seo_issues.length) lines.push(`- **Homepage SEO issues:** ${s.home.seo_issues.join("; ")}`);
    if (s.content?.flags.length) lines.push(`- **Content flags:** ${s.content.flags.join(", ")}`);
    lines.push("");
  }
  lines.push("## Limitations");
  for (const l of a.limitations) lines.push(`- ${l}`);
  return lines.join("\n");
}

// The compact fact sheet the model writes its strategic read from.
export function competitorFactsForModel(a: CompetitorAnalysis, ownName: string): string {
  return JSON.stringify(
    {
      keyword: a.keyword,
      own: a.own && { name: ownName, domain: a.own.domain, features: a.own.features, tech: a.own.tech, home: a.own.home, ctas: a.own.ctas, content: a.own.content, home_text: a.own.home_text },
      competitors: a.competitors.map((c) => ({ name: c.name, domain: c.domain, features: c.features, tech: c.tech, home: c.home, ctas: c.ctas, content: c.content, avg_word_count: c.avg_word_count, home_text: c.home_text })),
      gaps: a.gaps,
      serp: a.serp && { consensus: a.serp.consensus, entries: a.serp.entries.map((e) => ({ rank: e.rank, domain: e.domain, page_type: e.page_type, title: e.title })) },
      limitations: a.limitations,
    },
    null,
    1,
  ).slice(0, 24_000);
}

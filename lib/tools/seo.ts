// The SEO / GEO / AEO Bot's measuring and planning tools. The rules live in the pure
// lib/seo modules; this file picks the site, stores snapshots (intel_snapshots) and
// writes the report. Every number comes from code or a named API, never from a model.
import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { generateTextForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { parseProfile, companyBrief } from "@/lib/company/profile";
import { collectKeywords, domainOf } from "@/lib/intelligence/signals-fetch";
import { webSearch } from "@/lib/intelligence/web-search";
import { safeFetch } from "@/lib/intelligence/url-safety";
import { USER_AGENT } from "@/lib/intelligence/crawler";
import { lastSnapshot, saveSignalReport, saveSnapshot } from "@/lib/tools/intelligence-signals";
import { aiCrawlerAccess, auditSite, diffPage, snapshotOf, validateLlmsTxt, type Drift, type Issue, type PageSnapshot } from "@/lib/seo/audit";
import { engines, readCitation, type Citation } from "@/lib/seo/citations";
import { fetchText, readPage, readPages, robotsText, sitePages } from "@/lib/seo/fetch";
import { analyzeGsc, fetchSpeed, gscClient, serviceAccount, type SpeedResult } from "@/lib/seo/google";
import { answerPrompt, citedPicks, judge, nearestPage, VERDICTS } from "@/lib/seo/answers";
import { commonCrawlPages, PLACES, realMentions, wikidataEntry, wikipediaPages } from "@/lib/seo/mentions";
import { bareHost, pageKey, parsePage, words, type PageFacts } from "@/lib/seo/page";
import { checkQuality } from "@/lib/seo/quality";
import { scoreReadiness } from "@/lib/seo/readiness";
import { buildBrief, clusterBySerp, linkIdeas, planKeyword, positionOf, terms, type Serp } from "@/lib/seo/research";
import { buildSchema, jsonLdScript, schemaProblems } from "@/lib/seo/schema";

type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };
export const SEO_BOT_ID = "seo";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireCtx(ctx?: ToolCtx): ToolCtx {
  if (!ctx) throw new Error("SEO tools need the business and task they run for");
  return ctx;
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const clampInt = (v: unknown, def: number, min: number, max: number) => {
  const n = v === undefined || v === null || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};
// A list may come as an array (agent) or as text with commas or new lines (form).
const list = (v: unknown, max: number) =>
  [...new Set((Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\n,]+/) : []).filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean))].slice(0, max);
const msg = (err: unknown) => (err instanceof Error ? err.message : String(err));
const cell = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim() || "-";
const table = (head: string[], rows: unknown[][]) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
const notes = (items: string[]) => (items.length ? `\n\n## Limitations\n${[...new Set(items)].slice(0, 12).map((e) => `- ${e}`).join("\n")}` : "");
const today = () => new Date().toISOString().slice(0, 10);
const path = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
};

async function company(businessId: string) {
  const { data, error } = await getSupabase().from("businesses").select("name, type, goal, profile").eq("id", businessId).single();
  if (error || !data) throw new Error(`could not load the company: ${error?.message ?? "not found"}`);
  const parsed = parseProfile(data.profile);
  const profile = parsed.ok ? parsed.profile : {};
  return { name: String(data.name), profile, brief: companyBrief(data, profile), host: profile.website ? domainOf(profile.website) : "" };
}

// The site to work on: the one named in the call, else the company's own.
async function siteFor(businessId: string, params: Record<string, unknown>) {
  const c = await company(businessId);
  const host = domainOf(str(params.domain) || str(params.url) || str(params.website)) || c.host;
  if (!host) throw new Error("no website to check: add the company website in Settings, or pass domain");
  return { ...c, host, own: host === c.host };
}

// What people call the company: the given brand, its saved name, and the name in its address.
const brandNames = (params: Record<string, unknown>, s: { own: boolean; name: string; host: string }) =>
  [str(params.brand), s.own ? s.name : "", s.host.split(".")[0]].filter((n, i, all) => n.length > 2 && all.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i);

// Sites that need a login or JavaScript, so their pages cannot be read as sources.
const UNREADABLE = /(?:^|\.)(?:youtube|facebook|linkedin|instagram|pinterest|twitter|x|tiktok)\.com$/;

function httpsUrl(raw: string): string {
  const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  u.protocol = "https:";
  return u.toString();
}

async function report(ctx: ToolCtx, title: string, md: string) {
  const saved = await saveSignalReport(ctx.businessId, { title, body: `# ${title}\n\n${md}` });
  return { report: `# ${title}\n\n${md}`, ...saved };
}

const change = (now: number, before: unknown) => (typeof before === "number" ? (now === before ? " (unchanged)" : ` (${now > before ? "+" : ""}${now - before} since last time)`) : "");

// Runs jobs a few at a time so search engines and small sites are not flooded.
// With onError, a failed job gives null and the rest go on.
async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]>;
async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>, onError: (item: T, err: unknown) => void): Promise<Array<R | null>>;
async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>, onError?: (item: T, err: unknown) => void): Promise<Array<R | null>> {
  const out: Array<R | null> = new Array(items.length).fill(null);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const n = i++;
      try {
        out[n] = await fn(items[n]);
      } catch (err) {
        if (!onError) throw err;
        onError(items[n], err);
      }
    }
  }));
  return out;
}

async function serpsFor(keywords: string[], depth: number): Promise<{ serps: Serp[]; providers: string[]; errors: string[] }> {
  const errors: string[] = [];
  const providers = new Set<string>();
  const rows = await pool(keywords, 2, async (keyword) => {
    try {
      const r = await webSearch({ query: keyword, maxResults: depth });
      if (!r.results.length) errors.push(`no results for "${keyword}"${r.errors[0] ? ` (${r.errors[0].slice(0, 100)})` : ""}`);
      else providers.add(r.provider.replace(/ \(cached\)$/, ""));
      return { keyword, results: r.results.map((x) => ({ url: x.url, title: x.title })) };
    } catch (err) {
      errors.push(`search failed for "${keyword}": ${msg(err).slice(0, 120)}`);
      return { keyword, results: [] };
    }
  });
  return { serps: rows.filter((r) => r.results.length), providers: [...providers], errors };
}

const RANK_NOTE = "Positions come from a live web search across several engines, not from Google alone. Use them to see direction; Search Console has the exact Google positions.";

export const seoTools = {
  async audit_technical_seo(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const { host } = await siteFor(c.businessId, params);
    const site = await sitePages(host, clampInt(params.max_pages, 15, 3, 40));
    const [{ pages, errors }, robots, llms] = await Promise.all([readPages(site.picked), robotsText(new URL(site.home).origin), fetchText(`${new URL(site.home).origin}/llms.txt`)]);
    if (!pages.length) throw new Error(`could not read any page on ${host} (${errors[0] ?? "no pages found"})`);

    errors.push(...site.warnings);
    const issues: Issue[] = [];
    if (!site.urls.length) issues.push({ id: "no_sitemap", severity: "warning", title: "No XML sitemap found", fix: "Publish /sitemap.xml and list it in robots.txt.", urls: [] });
    const crawlers = aiCrawlerAccess(robots);
    const blocked = crawlers.filter((x) => x.use === "search" && !x.allowed);
    if (blocked.some((x) => x.agent === "Googlebot")) issues.push({ id: "google_blocked", severity: "critical", title: "robots.txt blocks Googlebot", fix: "Allow Googlebot in robots.txt.", urls: [] });
    if (blocked.some((x) => x.agent !== "Googlebot")) issues.push({ id: "ai_blocked", severity: "warning", title: `robots.txt blocks AI search: ${blocked.filter((x) => x.agent !== "Googlebot").map((x) => x.agent).join(", ")}`, fix: "Allow these crawlers if AI answers should cite the site.", urls: [] });

    // Links from audited pages to our own pages we have not read yet: do they work?
    const known = new Set(pages.map((p) => pageKey(p.url)));
    const targets = new Map<string, { url: string; from: string }>();
    for (const p of pages) for (const l of p.internal_links) if (!known.has(pageKey(l.href)) && !/\.(pdf|jpe?g|png|webp|svg|zip|mp4)$/i.test(l.href)) targets.set(pageKey(l.href), { url: l.href, from: p.url });
    const sample = [...targets.values()].slice(0, 20);
    const broken = (
      await pool(sample, 3, async (t) => {
        try {
          const r = await safeFetch(t.url, { headers: { "User-Agent": USER_AGENT }, timeoutMs: 10_000, maxBytes: 2048 });
          return r.status === 404 || r.status === 410 || r.status >= 500 ? { ...t, status: r.status } : null;
        } catch {
          return null; // unreachable from here is not proof the link is broken
        }
      })
    ).filter((x): x is { url: string; from: string; status: number } => x !== null);
    if (broken.length) issues.push({ id: "broken_links", severity: "warning", title: "Links to pages that do not work", fix: "Fix the link or redirect the address (301).", urls: broken.map((b) => `${b.url} (${b.status}, linked from ${path(b.from)})`) });

    const a = auditSite(pages, issues);
    const prev = await lastSnapshot(c.businessId, "seo_audit", host);
    await saveSnapshot(c.businessId, "seo_audit", host, { score: a.score, counts: a.counts, pages: pages.length, issues: a.issues.map((i) => ({ id: i.id, severity: i.severity, n: i.urls.length })) }, prev?.content_hash);
    const llmsProblems = llms?.status === 200 ? validateLlmsTxt(llms.body, llms.type) : null;
    const trend = change(a.score, prev?.data.score);
    const md =
      `**Score ${a.score}/100**${trend}. ${pages.length} pages read out of ${site.urls.length} in the sitemap. ${a.counts.critical} critical, ${a.counts.warning} warning${a.counts.warning === 1 ? "" : "s"}, ${a.counts.notice} notice${a.counts.notice === 1 ? "" : "s"}.\n\n` +
      `## What to fix, most important first\n\n` +
      (a.issues.length
        ? a.issues.map((i, n) => `### ${n + 1}. ${i.title} (${i.severity}${i.urls.length ? `, ${i.urls.length} page${i.urls.length === 1 ? "" : "s"}` : ""})\n${i.fix}\n${i.urls.slice(0, 6).map((u) => `- ${u}`).join("\n")}${i.urls.length > 6 ? `\n- and ${i.urls.length - 6} more` : ""}`).join("\n\n")
        : "No problems found on the pages read.") +
      `\n\n## AI crawler access\n\n${table(["Crawler", "Used by", "Purpose", "Allowed"], crawlers.map((x) => [x.agent, x.owner, x.use, x.allowed ? "yes" : "no"]))}\n\n` +
      `llms.txt: ${llmsProblems === null ? "not found (optional; Google does not use it)" : llmsProblems.length ? llmsProblems.join("; ") : "present and valid"}.` +
      notes([...errors, ...(sample.length < targets.size ? [`only ${sample.length} of ${targets.size} further internal links were tested`] : []), "The pages are a sample from the sitemap; content drawn only by JavaScript is not seen."]);
    return {
      status: "ok",
      summary: `Technical SEO of ${host}: ${a.score}/100${trend}, ${a.counts.critical} critical and ${a.counts.warning} warning(s) on ${pages.length} pages; first fix: ${a.issues[0]?.title ?? "none"}`,
      data: { domain: host, score: a.score, counts: a.counts, pages_read: pages.length, sitemap_urls: site.urls.length, issues: a.issues.map((i) => ({ ...i, urls: i.urls.slice(0, 20) })), crawlers, broken_links: broken, handoff: false, ...(await report(c, `Technical SEO audit: ${host} (${today()})`, md)) },
    };
  },

  async check_page_speed(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const { host } = await siteFor(c.businessId, params);
    const url = str(params.url) ? httpsUrl(str(params.url)) : `https://${host}/`;
    const runs = await Promise.allSettled([fetchSpeed(url, "mobile"), fetchSpeed(url, "desktop")]);
    const ok = runs.filter((r): r is PromiseFulfilledResult<SpeedResult> => r.status === "fulfilled").map((r) => r.value);
    const errors = runs.filter((r): r is PromiseRejectedResult => r.status === "rejected").map((r) => msg(r.reason));
    if (!ok.length) throw new Error(errors[0]);
    const vital = (v?: { value: number; unit: string; rating: string }) => (v ? `${v.value}${v.unit ? ` ${v.unit}` : ""} (${v.rating})` : "no data");
    const md =
      `Page: ${url}\n\n## Real visitors (last 28 days, Chrome)\n\n${table(["Device", "Data for", "LCP (good ≤2500 ms)", "INP (good ≤200 ms)", "CLS (good ≤0.1)"], ok.map((r) => [r.device, r.field, vital(r.vitals.lcp), vital(r.vitals.inp), vital(r.vitals.cls)]))}\n\n` +
      `## Lab test\n\n${table(["Device", "Score", "LCP ms", "Blocking ms", "CLS"], ok.map((r) => [r.device, r.lab_score, r.lab.lcp_ms, r.lab.tbt_ms, r.lab.cls]))}\n\n` +
      ok.filter((r) => r.opportunities.length).map((r) => `## Biggest savings (${r.device})\n${r.opportunities.map((o) => `- ${o.title}: ${o.saves}`).join("\n")}`).join("\n\n") +
      notes([...errors, ...(ok.every((r) => r.field === "none") ? ["Google has too few visitors for this site to publish real-user numbers; only the lab test is available."] : [])]);
    const m = ok[0];
    return {
      status: "ok",
      summary: `Page speed of ${url}: ${ok.map((r) => `${r.device} ${r.lab_score ?? "?"}/100`).join(", ")}; real visitors: LCP ${vital(m.vitals.lcp)}, INP ${vital(m.vitals.inp)}, CLS ${vital(m.vitals.cls)}`,
      data: { url, results: ok, errors, handoff: false, ...(await report(c, `Page speed: ${bareHost(url)}${path(url)} (${today()})`, md)) },
    };
  },

  async score_ai_readiness(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const s = await siteFor(c.businessId, params);
    const keyword = str(params.keyword);
    const named = [...(str(params.url) ? [str(params.url)] : []), ...list(params.urls, 10)].map(httpsUrl);
    const site = named.length ? null : await sitePages(s.host, 6);
    const { pages, errors } = await readPages(named.length ? named : site!.picked);
    const live = pages.filter((p) => p.status < 400);
    if (!live.length) throw new Error(`could not read a page to score (${errors[0] ?? "the page returned an error"})`);
    const origin = new URL(live[0].url).origin;
    const [robots, llms] = await Promise.all([robotsText(origin), fetchText(`${origin}/llms.txt`)]);
    const brand = str(params.brand) || (s.own ? s.name : "") || undefined;
    const scored = live.map((p) => ({ url: p.url, title: p.title, ...scoreReadiness(p, { brand, keyword: keyword || undefined }) }));
    const avg = (k: "geo" | "aeo") => Math.round(scored.reduce((n, r) => n + r[k], 0) / scored.length);
    const geo = avg("geo");
    const aeo = avg("aeo");
    // Points lost across all pages, so the first fix is the one worth most.
    const lost = new Map<string, { label: string; fix: string; points: number; pages: number }>();
    for (const r of scored) for (const k of r.checks) if (k.points < k.max) {
      const e = lost.get(k.id) ?? { label: k.label, fix: k.fix, points: 0, pages: 0 };
      lost.set(k.id, { ...e, points: e.points + k.max - k.points, pages: e.pages + 1 });
    }
    const fixes = [...lost.values()].sort((a, b) => b.points - a.points);
    const subject = named.length === 1 ? pageKey(named[0]) : s.host;
    const prev = await lastSnapshot(c.businessId, "seo_readiness", subject);
    await saveSnapshot(c.businessId, "seo_readiness", subject, { geo, aeo, pages: scored.map((r) => ({ url: r.url, geo: r.geo, aeo: r.aeo })) }, prev?.content_hash);
    const crawlers = aiCrawlerAccess(robots);
    const blocked = crawlers.filter((x) => x.use === "search" && !x.allowed).map((x) => x.agent);
    const llmsProblems = llms?.status === 200 ? validateLlmsTxt(llms.body, llms.type) : null;
    const md =
      `**GEO ${geo}/100**${change(geo, prev?.data.geo)} (will an AI answer trust and cite it), **AEO ${aeo}/100**${change(aeo, prev?.data.aeo)} (is there an answer ready to lift).\n\n` +
      table(["Page", "GEO", "AEO"], scored.map((r) => [r.url, r.geo, r.aeo])) +
      `\n\n## What to improve, biggest gain first\n${fixes.map((f, i) => `${i + 1}. **${f.label}** (${f.pages} page${f.pages === 1 ? "" : "s"}): ${f.fix}`).join("\n")}` +
      scored.slice(0, 6).map((r) => `\n\n## ${r.title || r.url}\n${r.url}\n\n${table(["Check", "Points", "Found"], r.checks.map((k) => [k.label, `${k.points}/${k.max}`, k.found]))}`).join("") +
      `\n\n## Access\n- AI search crawlers blocked: ${blocked.join(", ") || "none"}\n- llms.txt: ${llmsProblems === null ? "not found (optional)" : llmsProblems.length ? llmsProblems.join("; ") : "valid"}` +
      notes(errors);
    return {
      status: "ok",
      summary: `AI readiness of ${named.length === 1 ? named[0] : s.host}: GEO ${geo}/100, AEO ${aeo}/100 over ${scored.length} page(s); biggest gain: ${fixes[0]?.label.toLowerCase() ?? "nothing left"}${blocked.length ? `; blocks ${blocked.join(", ")}` : ""}`,
      data: { domain: s.host, geo, aeo, pages: scored, fixes, blocked_crawlers: blocked, handoff: false, ...(await report(c, `AI readiness: ${named.length === 1 ? subject : s.host} (${today()})`, md)) },
    };
  },

  async search_console_report(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const sa = serviceAccount();
    if (!sa) throw new Error("Search Console is not connected: set GSC_SERVICE_ACCOUNT_JSON in .env.local and add that service account as a user of the property");
    const { host } = await siteFor(c.businessId, params);
    const property = str(params.property) || process.env.GSC_SITE_URL?.trim() || `sc-domain:${host}`;
    const days = clampInt(params.days, 28, 7, 90);
    const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
    // Google's numbers settle after about three days.
    const range = [day(days + 2), day(3)] as const;
    const before = [day(days * 2 + 2), day(days + 3)] as const;
    const query = await gscClient(sa);
    const [pages, queries, pairs, oldPages] = await Promise.all([query(property, ...range, ["page"]), query(property, ...range, ["query"]), query(property, ...range, ["query", "page"]), query(property, ...before, ["page"])]);
    const r = analyzeGsc({ pages, queries, pairs }, { pages: oldPages });
    const q = (rows: typeof r.striking) => (rows.length ? table(["Search", "Position", "Impressions", "Clicks", "CTR %"], rows.map((x) => [x.query, x.position, x.impressions, x.clicks, x.ctr_pct])) : "None.");
    const md =
      `${property}, ${range[0]} to ${range[1]} against the ${days} days before.\n\n**${r.totals.clicks} clicks** (${r.previous.clicks} before), **${r.totals.impressions} impressions** (${r.previous.impressions} before).\n\n` +
      `## Pages losing clicks (refresh these with plan_seo_refresh)\n\n${r.losing.length ? table(["Page", "Before", "Now", "Change %"], r.losing.map((x) => [x.page, x.before, x.now, x.change_pct])) : "None."}\n\n` +
      `## Almost there (positions 4 to 15)\n\n${q(r.striking)}\n\n## Seen but not clicked (rewrite title and description)\n\n${q(r.low_ctr)}\n\n` +
      `## Own pages competing for one search\n\n${r.competing.length ? r.competing.map((x) => `- **${x.query}** (${x.impressions} impressions): ${x.pages.join(", ")}`).join("\n") : "None."}`;
    return {
      status: "ok",
      summary: `Search Console for ${property}: ${r.totals.clicks} clicks (${r.previous.clicks} before), ${r.losing.length} page(s) losing clicks, ${r.striking.length} search(es) within reach, ${r.competing.length} with competing pages`,
      data: { property, range, ...r, handoff: false, ...(await report(c, `Search Console: ${host} (${today()})`, md)) },
    };
  },

  async map_keywords(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const { host } = await siteFor(c.businessId, params);
    const max = clampInt(params.max, 10, 2, 20);
    let keywords = list(params.keywords, max);
    const seed = str(params.seed);
    const errors: string[] = [];
    if (!keywords.length && seed) {
      const k = await collectKeywords(seed, { max: 60, maxCalls: 12 });
      // Buying searches first: they are the ones worth a page.
      const rank = { commercial: 0, comparison: 1, local: 2, question: 3, informational: 4 } as const;
      keywords = [...new Set([seed.toLowerCase(), ...[...k.keywords].sort((a, b) => rank[a.intent] - rank[b.intent]).map((x) => x.keyword)])].slice(0, max);
    }
    if (!keywords.length) throw new Error("map_keywords needs keywords or a seed phrase");
    const [{ serps, providers, errors: searchErrors }, site] = await Promise.all([serpsFor(keywords, 20), sitePages(host, 3)]);
    if (!serps.length) throw new Error(`live search returned nothing (${searchErrors[0] ?? "no provider"})`);
    errors.push(...searchErrors, ...site.warnings, ...(site.urls.length ? [] : [`no sitemap found on ${host}, so only pages seen in the results could be matched`]));
    const plans = serps.map((s) => planKeyword(s, host, site.urls)).sort((a, b) => b.priority - a.priority);
    const clusters = clusterBySerp(serps);
    const depth = new Map(serps.map((s) => [s.keyword, s.results.length]));
    const n = (a: string) => plans.filter((p) => p.action === a).length;
    const DO: Record<string, string> = { create: "Write a new page", improve: "Improve this page", merge: "Merge the competing pages", defend: "Keep it fresh" };
    const md =
      `Site: ${host}. ${plans.length} searches checked.\n\n## Plan, most valuable first\n\n${table(["Search", "Intent", "Position", "Do this", "Page"], plans.map((p) => [p.keyword, p.intent, p.position ?? `not in first ${depth.get(p.keyword)}`, DO[p.action], p.page ?? "none yet"]))}\n\n` +
      `## One page per group\nSearches in a group show the same results, so one page can win all of them.\n${clusters.map((x) => `- **${x.primary}**${x.keywords.length > 1 ? `: ${x.keywords.slice(1).join(", ")}` : ""}`).join("\n")}` +
      (plans.some((p) => p.competing_pages.length) ? `\n\n## Own pages competing\n${plans.filter((p) => p.competing_pages.length).map((p) => `- **${p.keyword}**: ${p.competing_pages.join(", ")}`).join("\n")}` : "") +
      notes([RANK_NOTE, "No search volumes: free sources do not have them.", ...errors]);
    return {
      status: "ok",
      summary: `Mapped ${plans.length} keyword(s) for ${host}: ${n("create")} need a new page, ${n("improve")} an improvement, ${n("merge")} a merge, ${n("defend")} already in the top 3; start with "${plans[0].keyword}" (${plans[0].action})`,
      data: { domain: host, plans, clusters, providers, handoff: false, ...(await report(c, `Keyword map: ${host}, ${seed || keywords[0]} (${today()})`, md)) },
    };
  },

  async check_rankings(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const { host } = await siteFor(c.businessId, params);
    const prev = await lastSnapshot(c.businessId, "seo_rankings", host);
    const before = (prev?.data.positions ?? {}) as Record<string, number | null>;
    const asked = list(params.keywords, 25).map((k) => k.toLowerCase());
    const keywords = asked.length ? asked : Object.keys(before).slice(0, 25);
    if (!keywords.length) throw new Error("check_rankings needs keywords the first time; after that it re-checks the same list");
    const { serps, errors } = await serpsFor(keywords, 20);
    if (!serps.length) throw new Error(`live search returned nothing (${errors[0] ?? "no provider"})`);
    const rows = serps.map((s) => {
      const position = positionOf(s, host);
      const was = s.keyword in before ? before[s.keyword] : undefined;
      const move = was === undefined ? "new" : was === position ? "same" : position === null ? "lost" : was === null || position < was ? "up" : "down";
      return { keyword: s.keyword, position, checked: s.results.length, before: was ?? null, move, url: s.results.find((r) => bareHost(r.url) === host)?.url ?? null, leader: bareHost(s.results[0].url) };
    });
    // Keep earlier keywords, and those whose search failed today, in the list.
    await saveSnapshot(c.businessId, "seo_rankings", host, { positions: { ...before, ...Object.fromEntries(rows.map((r) => [r.keyword, r.position])) } }, prev?.content_hash);
    const moved = rows.filter((r) => ["up", "down", "lost"].includes(r.move));
    const found = rows.filter((r) => r.position !== null).length;
    const md =
      `${host}: found for ${found} of ${rows.length} searches${prev ? `, compared with ${prev.captured_at.slice(0, 10)}` : " (first check, saved as the baseline)"}.\n\n` +
      table(["Search", "Position", "Before", "Change", "Our page", "First result"], rows.map((r) => [r.keyword, r.position ?? `not in first ${r.checked}`, r.move === "new" ? "-" : (r.before ?? "not found"), r.move, r.url, r.leader])) +
      notes([RANK_NOTE, ...errors]);
    return {
      status: "ok",
      summary: `Rankings for ${host}: found for ${found} of ${rows.length} search(es)${prev ? `; ${moved.filter((r) => r.move === "up").length} up, ${moved.filter((r) => r.move !== "up").length} down or lost` : "; baseline saved"}`,
      data: { domain: host, rows, changed: !prev || moved.length > 0, handoff: false, ...(await report(c, `Rankings: ${host} (${today()})`, md)) },
    };
  },

  async probe_ai_citations(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const s = await siteFor(c.businessId, params);
    const queries = list(params.queries ?? params.query, 5);
    if (!queries.length) throw new Error("probe_ai_citations needs queries: questions a buyer would ask an AI assistant");
    const { data: tracked } = await getSupabase().from("competitors").select("name, domain").eq("business_id", c.businessId).limit(30);
    const competitors = (tracked ?? []).map((t) => ({ name: String(t.name ?? ""), domain: domainOf(String(t.domain ?? "")) })).filter((t) => t.domain && t.domain !== s.host);
    const names = brandNames(params, s);
    const us = { host: s.host, names };
    const errors: string[] = [];
    let cost = 0;

    // The bot's own model writes the answers when it has a key; without one the best passages are the answer.
    const cfg = await resolveAgentModelConfig(c.businessId, "marketing:seo").catch(() => null);
    const model = cfg?.apiKey && cfg.adapterType !== "claude_local" ? cfg : null;
    const site = await sitePages(s.host, 3).catch(() => null);
    if (!site?.urls.length) errors.push(`no sitemap found on ${s.host}, so our closest page could not be compared`);
    errors.push(...(site?.warnings ?? []));

    const ownEngine = pool(queries, 2, async (q) => {
      const search = () => webSearch({ query: q, maxResults: 12, allowLlmSearch: false });
      let found = await search();
      // The local search engine times out now and then; one pause usually clears it.
      if (!found.results.length) {
        await new Promise((r) => setTimeout(r, 5000));
        found = await search();
      }
      const urls = found.results.map((r) => r.url).filter((u) => u.startsWith("https://") && !UNREADABLE.test(bareHost(u))).slice(0, 8);
      if (!urls.length) throw new Error(`no search results for "${q}"${found.errors[0] ? ` (${found.errors[0].slice(0, 100)})` : ""}`);
      const near = nearestPage(q, site?.urls ?? []);
      const [read, own] = await Promise.all([readPages(urls), near ? readPage(near).catch(() => null) : null]);
      const pages = read.pages.filter((p) => p.status < 400);
      if (pages.length < 2) throw new Error(`only ${pages.length} source(s) for "${q}" could be read (${read.errors[0] ?? "error pages"})`);
      const j = judge(q, pages, s.host, own && own.status < 400 ? own : null);
      let answer = "";
      let used = j.picks;
      if (model && j.picks.length) {
        try {
          const { system, prompt } = answerPrompt(q, j.picks);
          answer = await generateTextForAgent(model, system, prompt, async (usd) => { cost += usd; });
          const cited = citedPicks(answer, j.picks);
          if (cited.length) used = cited;
        } catch (err) {
          errors.push(`the bot's model could not write an answer (${msg(err).slice(0, 100)}), so the best passages were used`);
        }
      }
      const row = readCitation("our engine", q, { text: answer || used.map((p) => `${p.heading} ${p.text}`).join("\n"), urls: used.map((p) => p.url) }, us, competitors);
      return { ...row, verdict: j.verdict === "picked" && !row.cited ? ("outranked" as const) : j.verdict, page: near, answer, passages: used, own: j.own, read: pages.length };
    }, (q, err) => { errors.push(msg(err).includes(q) ? msg(err) : `"${q}": ${msg(err)}`); });

    // Real assistants, only where a key or login exists.
    const assistants = Promise.all(engines({ claude: params.ask_claude === true }).map(async (e) => {
      const out: Citation[] = [];
      for (const q of queries) {
        try {
          const a = await e.ask(q);
          cost += a.cost_usd;
          out.push(readCitation(e.name, q, a, us, competitors));
        } catch (err) {
          errors.push(`${e.name}: ${msg(err)}`);
          break; // a login or key problem fails every question the same way
        }
      }
      return out;
    }));
    const [mine, real] = await Promise.all([ownEngine.then((r) => r.filter((x) => x !== null)), assistants.then((r) => r.flat())]);
    if (cost > 0) {
      await getSupabase().from("events").insert({ business_id: c.businessId, task_id: UUID_RE.test(c.taskId) ? c.taskId : null, agent: "marketing", type: "llm_call", payload: { cost_usd: cost, purpose: "probe_ai_citations", bot_id: SEO_BOT_ID } });
    }
    if (!mine.length && !real.length) throw new Error(`no answer could be built (${[...new Set(errors)].slice(0, 3).join("; ")})`);

    const all: Citation[] = [...mine, ...real];
    const share = (rows: Citation[]) => (rows.length ? Math.round((rows.filter((r) => r.cited).length / rows.length) * 100) : null);
    const [picked, cited] = [share(mine), share(real)];
    const rivals = [...all.flatMap((r) => r.competitors).reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
    const prev = await lastSnapshot(c.businessId, "seo_citations", s.host);
    await saveSnapshot(c.businessId, "seo_citations", s.host, { picked_pct: picked, cited_pct: cited, answers: all.length, rows: all.map((r) => ({ engine: r.engine, query: r.query, cited: r.cited, mentioned: r.mentioned })) }, prev?.content_hash);
    const quote = (t: string) => cell(words(t).slice(0, 45).join(" ")) + (words(t).length > 45 ? "…" : "");
    const md =
      (mine.length
        ? `Our own answer engine used ${s.host} as a source in **${mine.filter((r) => r.cited).length} of ${mine.length}** answers${change(picked ?? 0, prev?.data.picked_pct)}. It works like an AI search engine: search the web, read the top pages, answer from the best passages. **This is a prediction, not what ChatGPT or Google answered.**\n\n` +
          table(["Question", "Result", "Do this next"], mine.map((r) => [r.query, VERDICTS[r.verdict].label, `${VERDICTS[r.verdict].next}${r.page ? ` Page: ${r.page}` : ""}`]))
        : "") +
      (real.length ? `\n\n## Real AI assistants\nLinked in **${real.filter((r) => r.cited).length} of ${real.length}** answers, named in **${real.filter((r) => r.mentioned).length}**.\n\n${table(["Assistant", "Question", "Named", "Linked", "Sources used"], real.map((r) => [r.engine, r.query, r.mentioned ? "yes" : "no", r.cited ? "yes" : "no", r.sources.slice(0, 5).join(", ")]))}` : "") +
      mine.map((r) => `\n\n## ${r.query}\n${r.answer ? `${r.answer.trim()}\n\n` : ""}The passages that won (${r.read} pages read):\n${r.passages.map((p, i) => `${i + 1}. **${bareHost(p.url)}**${p.heading ? `, "${cell(p.heading)}"` : ""}: ${quote(p.text)}`).join("\n")}${r.verdict !== "picked" && r.own ? `\n\nOur closest passage${r.own.heading ? `, "${cell(r.own.heading)}"` : ""}: ${quote(r.own.text)}` : ""}`).join("") +
      `\n\n## Competitors in these answers\n${rivals.length ? rivals.map(([n, k]) => `- ${n}: ${k}`).join("\n") : "None of the tracked competitors."}` +
      notes([...errors, "Which sources win changes with the live search results; look at the trend over several checks.", ...(real.length ? [] : ["No real assistant was asked. Perplexity needs PERPLEXITY_API_KEY; Claude needs a working login and the \"Also ask Claude\" option."])]);
    const n = (rows: Citation[]) => `${rows.filter((r) => r.cited).length} of ${rows.length}`;
    return {
      status: "ok",
      summary: `${s.host} ${mine.length ? `is a source in ${n(mine)} answers from our own AI search engine` : ""}${mine.length && real.length ? "; " : ""}${real.length ? `linked in ${n(real)} real assistant answers` : ""}${rivals[0] ? `; most seen rival: ${rivals[0][0]} (${rivals[0][1]})` : ""}`,
      data: { domain: s.host, picked_pct: picked, cited_pct: cited, results: mine.map(({ passages, own, ...r }) => ({ ...r, winning_sites: [...new Set(passages.map((p) => bareHost(p.url)))], our_closest_passage: own?.text ?? null })), assistants: real, errors, handoff: false, ...(await report(c, `AI citations: ${s.host} (${today()})`, md)) },
    };
  },

  async scan_brand_mentions(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const s = await siteFor(c.businessId, params);
    const names = brandNames(params, s);
    const name = names[0];
    const errors: string[] = [];
    type Row = { id: string; place: string; state: "found" | "not found" | "not checked"; urls: string[]; profile: boolean; next: string };
    const attempt = async (id: string, place: string, next: string, run: () => Promise<{ urls: string[]; profile: boolean }>): Promise<Row> => {
      try {
        const r = await run();
        return { id, place, next, state: r.urls.length ? "found" : "not found", ...r };
      } catch (err) {
        errors.push(`${place}: ${msg(err).slice(0, 120)}`);
        return { id, place, next, state: "not checked", urls: [], profile: false };
      }
    };
    const [places, wikipedia, wikidata, crawl] = await Promise.all([
      pool(PLACES, 2, (p) => attempt(p.id, p.name, p.next, async () => {
        const r = await webSearch({ query: `"${name}" site:${p.site}`, maxResults: 15, allowLlmSearch: false });
        if (!r.results.length && r.errors.length) throw new Error(r.errors[0]);
        const hits = realMentions(r.results, p.site, names).map((x) => x.url);
        const own = hits.filter((u) => p.own?.test(u));
        return { urls: [...new Set([...own, ...hits])].slice(0, 6), profile: own.length > 0 };
      })),
      attempt("wikipedia", "Wikipedia", "Needs independent press coverage first; never write your own article.", async () => {
        const pages = await wikipediaPages(name);
        return { urls: pages.map((p) => p.url), profile: Boolean(pages[0]?.about) };
      }),
      attempt("wikidata", "Wikidata", "Add an entry with the official website, once independent sources describe the company.", async () => {
        const e = await wikidataEntry(names, s.host);
        return { urls: e ? [`https://www.wikidata.org/wiki/${e.id}`] : [], profile: Boolean(e) };
      }),
      commonCrawlPages(s.host).catch((err) => { errors.push(`Common Crawl: ${msg(err)}`); return null; }),
    ]);
    const rows: Row[] = [...places, wikipedia, wikidata];
    const checked = rows.filter((r) => r.state !== "not checked");
    if (!checked.length) throw new Error(`no place could be checked (${errors[0] ?? "no answer"})`);
    const found = rows.filter((r) => r.state === "found");
    const prev = await lastSnapshot(c.businessId, "seo_mentions", s.host);
    const before = new Set(Array.isArray(prev?.data.urls) ? (prev.data.urls as string[]) : []);
    const urls = found.flatMap((r) => r.urls);
    const fresh = prev ? urls.filter((u) => !before.has(u)) : [];
    // Keep earlier finds: a search that misses a page today does not mean it is gone.
    await saveSnapshot(c.businessId, "seo_mentions", s.host, { urls: [...new Set([...before, ...urls])].slice(0, 500), found: found.map((r) => r.id) }, prev?.content_hash);
    const missing = rows.filter((r) => r.state === "not found");
    const md =
      `**${name}** was found on **${found.length} of ${checked.length}** places AI answers often draw from.${prev ? ` ${fresh.length} page(s) not seen before.` : ""}\n\n` +
      table(["Place", "Result", "Own profile seen", "Example"], rows.map((r) => [r.place, r.state, r.profile ? "yes" : r.state === "not checked" ? "-" : "no", r.urls[0]])) +
      `\n\n## Do next\n${missing.slice(0, 5).map((r) => `- **${r.place}**: ${r.next}`).join("\n") || "- Present everywhere checked. Keep the profiles current."}` +
      (fresh.length ? `\n\n## New since last time\n${fresh.slice(0, 15).map((u) => `- ${u}`).join("\n")}` : "") +
      `\n\n## In AI training data\n${crawl ? `${crawl.capped ? "At least " : ""}${crawl.pages} of our addresses are in ${crawl.crawl}, the public web copy many models are trained on.` : "Common Crawl did not answer, so this was not checked."}` +
      notes([...errors, `"Not found" means search did not show it, not that nothing exists.`, `Looked for: ${names.join(", ")}.`, "Studies link brand mentions with AI visibility; that is not proof that one causes the other."]);
    return {
      status: "ok",
      summary: `${name} found on ${found.length} of ${checked.length} places AI answers draw from${missing.length ? `; missing: ${missing.slice(0, 4).map((r) => r.place).join(", ")}` : ""}`,
      data: { domain: s.host, brand: name, places: rows, new_pages: fresh, common_crawl: crawl, errors, handoff: false, ...(await report(c, `Brand mentions: ${name} (${today()})`, md)) },
    };
  },

  async check_content_quality(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const id = str(params.content_id);
    let page: PageFacts;
    let title: string;
    if (id) {
      if (!UUID_RE.test(id)) throw new Error("content_id must be the id of a saved draft");
      const { data } = await getSupabase().from("content_items").select("title, body").eq("id", id).eq("business_id", c.businessId).maybeSingle();
      if (!data) throw new Error("no draft with that content_id");
      page = parsePage(`https://${(await company(c.businessId)).host || "draft.example"}/`, String(data.body));
      title = String(data.title);
    } else {
      if (!str(params.url)) throw new Error("check_content_quality needs url or content_id");
      page = await readPage(httpsUrl(str(params.url)));
      if (page.status >= 400) throw new Error(`${page.url} returned ${page.status}`);
      title = path(page.url);
    }
    const q = checkQuality(page);
    if (q.words < 50) throw new Error(`only ${q.words} words could be read, too few to judge (the page may need JavaScript)`);
    const stock = q.stock_phrases.reduce((n, p) => n + p.times, 0);
    const short = (t: string) => `${words(t).slice(0, 28).join(" ")}${words(t).length > 28 ? "…" : ""}`;
    const md =
      `${page.word_count} words, ${q.facts_per_100_words} figures and names per 100 words.\n\n` +
      `## Claims without a source (${q.unsourced_claims.length})\n${q.unsourced_claims.slice(0, 15).map((x) => `- ${short(x.claim)}${x.where ? ` (under "${x.where}")` : ""}`).join("\n") || "- none"}${q.unsourced_claims.length ? "\n\nLink each one to where the figure comes from, or remove it. Our own numbers need the date and how they were measured." : ""}\n\n` +
      `## Stock phrases (${stock})\n${q.stock_phrases.length ? table(["Phrase", "Times", "Instead"], q.stock_phrases.map((p) => [p.found, p.times, p.instead])) : "- none"}\n\n` +
      `## Sentences over 32 words (${q.long_sentences.length})\n${q.long_sentences.slice(0, 8).map((t) => `- ${short(t)}`).join("\n") || "- none"}\n\n` +
      `## Repeated paragraphs (${q.repeated.length})\n${q.repeated.slice(0, 5).map((t) => `- ${short(t)}`).join("\n") || "- none"}` +
      (q.hidden_characters ? `\n\n## Hidden characters\n${q.hidden_characters} invisible characters left by copy and paste. Paste the text as plain text to remove them.` : "") +
      notes(["Phrase checks are for English.", "This finds wording to fix. It cannot tell whether a claim is true, or who wrote the text."]);
    return {
      status: "ok",
      summary: `Content quality of ${title}: ${q.unsourced_claims.length} claim(s) without a source, ${stock} stock phrase(s), ${q.long_sentences.length} over-long sentence(s), ${q.repeated.length} repeated paragraph(s)`,
      data: { url: id ? null : page.url, content_id: id || null, ...q, long_sentences: q.long_sentences.slice(0, 20), unsourced_claims: q.unsourced_claims.slice(0, 40), handoff: false, ...(await report(c, `Content quality: ${title} (${today()})`, md)) },
    };
  },

  async create_content_brief(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const keyword = str(params.keyword);
    if (!keyword) throw new Error("create_content_brief needs a keyword");
    const { host } = await siteFor(c.businessId, params);
    const [{ serps, errors }, site, suggestions] = await Promise.all([serpsFor([keyword], 15), sitePages(host, 3), collectKeywords(keyword, { max: 40, maxCalls: 12 }).catch(() => null)]);
    if (!serps.length) throw new Error(`live search returned nothing for "${keyword}" (${errors[0] ?? "no provider"})`);
    const skip = /(youtube|reddit|quora|facebook|linkedin|instagram|pinterest|twitter|x|amazon|github|wikipedia|medium)\.(com|org)$/;
    const rivals = serps[0].results.filter((r) => bareHost(r.url) !== host && !skip.test(bareHost(r.url)) && r.url.startsWith("https://"));
    const read = await readPages(rivals.slice(0, 7).map((r) => r.url));
    const pages = read.pages.filter((p) => p.status < 400 && p.word_count >= 150).slice(0, 5);
    if (pages.length < 2) throw new Error(`only ${pages.length} of the top pages could be read, too few for an honest brief (${read.errors[0] ?? "thin pages"})`);
    const b = buildBrief(keyword, pages, (suggestions?.keywords ?? []).filter((k) => k.intent === "question").map((k) => k.keyword));
    const plan = planKeyword(serps[0], host, site.urls);
    // Our pages closest in topic, to link to from the new page.
    const want = terms(keyword);
    const links = site.urls
      .map((u) => ({ url: u, hits: terms(new URL(u).pathname).filter((t) => want.includes(t)).length }))
      .filter((x) => x.hits > 0 && (!plan.page || pageKey(x.url) !== pageKey(plan.page)))
      .sort((a, z) => z.hits - a.hits || a.url.length - z.url.length)
      .slice(0, 6)
      .map((x) => x.url);
    const brief = { ...b, existing_page: plan.page, position: plan.position, internal_links: links, sources: pages.map((p) => p.url) };
    const prev = await lastSnapshot(c.businessId, "seo_brief", keyword.toLowerCase());
    await saveSnapshot(c.businessId, "seo_brief", keyword.toLowerCase(), brief as unknown as Record<string, unknown>, prev?.content_hash);
    const md =
      `Search: **${keyword}** (${b.intent}). Aim for about **${b.target_words} words**.\n\n` +
      (plan.page ? `**We already have a page for this**: ${plan.page}${plan.position ? ` (position ${plan.position})` : ""}. Improve it instead of writing a second one.\n\n` : "") +
      `## Sections the top pages share\n${b.sections.length ? b.sections.map((s) => `- **${s.heading}** (${s.used_by} of ${pages.length})`).join("\n") : "- The top pages share no common sections: room to set our own structure."}\n\n` +
      `## Questions to answer\nPut a 40 to 60 word answer directly under each one.\n${b.questions.map((q) => `- ${q}`).join("\n") || "- none found"}\n\n` +
      `## Format\n- ${b.tables_used} of ${pages.length} use a table, ${b.faq_used} have an FAQ.\n\n## Link to our pages\n${links.map((u) => `- ${u}`).join("\n") || "- no related page in the sitemap"}\n\n` +
      `## Pages compared\n${table(["Page", "Words"], b.word_counts.map((w) => [w.url, w.words]))}` +
      notes([...errors, ...read.errors, "Use the headings as topics to cover in our own words, not as text to copy."]);
    return {
      status: "ok",
      summary: `Brief for "${keyword}": about ${b.target_words} words, ${b.sections.length} shared topic(s), ${b.questions.length} question(s)${plan.page ? `; we already have ${path(plan.page)}, so improve that page` : ""}`,
      data: { ...brief, handoff: false, ...(await report(c, `Content brief: ${keyword} (${today()})`, md)) },
    };
  },

  async suggest_internal_links(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    if (!str(params.url)) throw new Error("suggest_internal_links needs url: the page that should get more links");
    const url = httpsUrl(str(params.url));
    const target = await readPage(url);
    if (target.status >= 400) throw new Error(`${url} returned ${target.status}`);
    const host = bareHost(target.url);
    const site = await sitePages(host, 400);
    const slug = terms(new URL(target.url).pathname);
    // Pages about the same topic first: they are the likeliest to mention it.
    const related = site.picked
      .map((u) => ({ u, hits: terms(new URL(u).pathname).filter((t) => slug.includes(t)).length }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, clampInt(params.max_pages, 25, 5, 40))
      .map((x) => x.u);
    const { pages, errors } = await readPages(related);
    const lastSegment = new URL(target.url).pathname.split("/").filter(Boolean).pop()?.replace(/[-_]+/g, " ") ?? "";
    const phrases = [...new Set([...list(params.keyword, 5), lastSegment, target.h1[0] ?? "", target.title.split(/\s[|–-]\s/)[0]].map((p) => p.toLowerCase().trim()))].filter((p) => p.length > 3 && p.split(/\s+/).length <= 8);
    const { inbound, ideas } = linkIdeas(target.url, phrases, pages);
    const md =
      `Page to strengthen: ${target.url}\n\n${pages.length} related pages read: **${inbound.length} already link to it**, **${ideas.length} mention the topic without a link**.\n\n` +
      `## Add these links\n${ideas.length ? table(["On this page", "Link this text", "Where"], ideas.map((i) => [i.from, i.anchor, `…${i.context}…`])) : `No page read mentions ${phrases.map((p) => `"${p}"`).join(", ")} without linking. Try another keyword.`}\n\n` +
      `## Already linking\n${inbound.map((i) => `- ${i.from} ("${i.anchor || "image or empty link"}")`).join("\n") || "- none"}` +
      notes([...errors, ...site.warnings, `Looked for: ${phrases.join(", ")}.`]);
    return {
      status: "ok",
      summary: `Internal links to ${path(target.url)}: ${inbound.length} of ${pages.length} pages read link to it, ${ideas.length} more could`,
      data: { url: target.url, inbound, ideas, phrases, pages_read: pages.length, handoff: false, ...(await report(c, `Internal links: ${host}${path(target.url)} (${today()})`, md)) },
    };
  },

  async generate_schema(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    if (!str(params.url)) throw new Error("generate_schema needs url");
    const s = await siteFor(c.businessId, params);
    const page = await readPage(httpsUrl(str(params.url)));
    if (page.status >= 400) throw new Error(`${page.url} returned ${page.status}`);
    const found = page.json_ld.flatMap((n) => (Array.isArray(n["@graph"]) ? (n["@graph"] as Array<Record<string, unknown>>) : [n])).find((n) => /Organization|LocalBusiness/.test(String(n?.["@type"])));
    const name = str(params.org_name) || (typeof found?.name === "string" ? found.name : "") || (s.own ? s.name : "");
    if (!name) throw new Error(`the page does not name its organization; pass org_name`);
    const asked = str(params.type).toLowerCase();
    const kind = asked === "article" || asked === "service" || asked === "page" ? asked : /\/(blog|news|articles?|insights|guides?)\//.test(page.url) || page.schema_types.some((t) => /Article|BlogPosting/.test(t)) ? "article" : /\/(services?|solutions?|products?|development|clone)/.test(page.url) ? "service" : "page";
    const { graph, skipped } = buildSchema(page, { name, url: new URL(page.url).origin, description: s.own ? s.profile.product : undefined }, kind);
    const problems = schemaProblems(graph);
    if (problems.length) throw new Error(`could not build valid schema: ${problems.join("; ")}`);
    const script = graph.length ? jsonLdScript(graph) : "";
    const types = graph.map((n) => String(n["@type"]));
    const md =
      `Page: ${page.url}\n\nAlready on the page: ${page.schema_types.join(", ") || "none"}${page.json_ld_errors ? ` (${page.json_ld_errors} block(s) with invalid JSON)` : ""}.\n\n` +
      (script ? `Add to the page's head:\n\n\`\`\`html\n${script}\n\`\`\`` : "The page already has every type this tool can build from its content.") +
      notes([...(types.includes("FAQPage") ? ["Google shows FAQ rich results only for a few authoritative sites; the markup still helps other engines read the answers."] : []), "Only facts found on the page are used. Check it in Google's Rich Results Test before adding it."]);
    return {
      status: "ok",
      summary: script ? `Schema for ${path(page.url)}: ${types.join(", ")}${skipped.length ? ` (already there: ${skipped.join(", ")})` : ""}` : `${path(page.url)} already has the schema it needs (${skipped.join(", ")})`,
      data: { url: page.url, types, skipped, script, handoff: false, ...(await report(c, `Schema: ${bareHost(page.url)}${path(page.url)} (${today()})`, md)) },
    };
  },

  async generate_llms_txt(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const s = await siteFor(c.businessId, params);
    const site = await sitePages(s.host, clampInt(params.max_pages, 20, 5, 40));
    const { pages, errors } = await readPages(site.picked);
    const live = pages.filter((p) => p.status < 400 && !/noindex/.test(p.robots) && p.title);
    if (!live.length) throw new Error(`could not read any page on ${s.host} (${errors[0] ?? "no pages"})`);
    const home = live.find((p) => pageKey(p.url) === pageKey(site.home)) ?? live[0];
    const name = str(params.name) || (s.own ? s.name : "") || home.og_title.split(/\s[|–:-]\s/)[0] || s.host;
    const one = (t: string) => t.replace(/\s+/g, " ").replace(/[[\]]/g, "").trim();
    const groups = new Map<string, PageFacts[]>();
    for (const p of live) {
      if (p === home) continue;
      const parts = new URL(p.url).pathname.split("/").filter(Boolean);
      const g = /^(about|contact|careers?|privacy|terms|team)/.test(parts[0] ?? "") ? "Company" : parts.length > 1 ? parts[0].replace(/[-_]+/g, " ").replace(/^\w/, (x) => x.toUpperCase()) : "Main pages";
      groups.set(g, [...(groups.get(g) ?? []), p]);
    }
    const line = (p: PageFacts) => `- [${one(p.title.split(/\s[|–]\s/)[0])}](${p.url})${p.meta_description ? `: ${one(p.meta_description)}` : ""}`;
    const about = one((s.own ? s.profile.value_proposition : "") || home.meta_description);
    const body = `# ${one(name)}\n\n${about ? `> ${about}\n\n` : ""}## Start here\n\n${line(home)}\n${[...groups].map(([g, ps]) => `\n## ${g}\n\n${ps.map(line).join("\n")}\n`).join("")}`;
    const problems = validateLlmsTxt(body);
    if (problems.length) throw new Error(`the generated file is not valid: ${problems.join("; ")}`);
    const old = await fetchText(`${new URL(site.home).origin}/llms.txt`);
    const existing = old?.status === 200 && !validateLlmsTxt(old.body, old.type).length;
    const md = `${existing ? "The site already has a valid llms.txt; compare before replacing it." : "The site has no valid llms.txt."} Upload this as /llms.txt:\n\n\`\`\`text\n${body.trim()}\n\`\`\`` + notes(["llms.txt is optional. Google does not use it; some AI tools read it.", ...errors]);
    return {
      status: "ok",
      summary: `llms.txt for ${s.host}: ${live.length} page(s) in ${groups.size + 1} section(s)${existing ? "; the site already has one" : ""}`,
      data: { domain: s.host, body, pages: live.length, existing, handoff: false, ...(await report(c, `llms.txt: ${s.host} (${today()})`, md)) },
    };
  },

  async monitor_seo_changes(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const c = requireCtx(ctx);
    const { host } = await siteFor(c.businessId, params);
    const prev = await lastSnapshot(c.businessId, "seo_pages", host);
    const old = (prev?.data.pages ?? {}) as Record<string, PageSnapshot & { url: string }>;
    const asked = list(params.urls, 40).map(httpsUrl).filter((u) => bareHost(u) === host);
    const watched = [...new Map([...Object.values(old).map((p) => p.url), ...asked].map((u) => [pageKey(u), u])).values()].slice(0, 40);
    const targets = watched.length ? watched : (await sitePages(host, clampInt(params.max_pages, 15, 3, 40))).picked;
    const { pages, errors } = await readPages(targets);
    if (!pages.length) throw new Error(`could not read any page on ${host} (${errors[0] ?? "no pages"})`);
    const next = { ...old };
    const drift: Drift[] = [];
    // Keyed by the address we asked for, so a new redirect does not look like a new page.
    for (const p of pages) {
      const asked = targets.find((t) => pageKey(t) === pageKey(p.redirected_from ?? p.url)) ?? targets.find((t) => pageKey(t) === pageKey(p.url)) ?? p.url;
      const key = pageKey(asked);
      const snap = snapshotOf(p);
      if (old[key]) {
        drift.push(...diffPage(asked, old[key], snap));
        if (pageKey(p.url) !== key) drift.push({ url: asked, field: "redirect", severity: "warning", before: asked, after: p.url });
      }
      // While a page is down keep its last good content, so edits still show once it is back.
      next[key] = { url: asked, ...(snap.status >= 400 && old[key] ? { ...old[key], status: snap.status } : snap) };
    }
    await saveSnapshot(c.businessId, "seo_pages", host, { pages: next }, prev?.content_hash);
    const order = { critical: 0, warning: 1, notice: 2 };
    drift.sort((a, b) => order[a.severity] - order[b.severity]);
    const critical = drift.filter((d) => d.severity === "critical").length;
    const base = { domain: host, pages_checked: pages.length, drift, changed: drift.length > 0, handoff: false };
    if (!prev || !drift.length) {
      return { status: "ok", summary: prev ? `No SEO changes on ${pages.length} page(s) of ${host} since ${prev.captured_at.slice(0, 10)}` : `Saved ${pages.length} page(s) of ${host} as the baseline; the next run shows what changed`, data: { ...base, errors } };
    }
    if (params.report === false) return { status: "ok", summary: `${drift.length} SEO change(s) on ${host}${critical ? `, ${critical} critical` : ""}: ${drift[0].field} on ${path(drift[0].url)}`, data: { ...base, errors } };
    const md = `Since ${prev.captured_at.slice(0, 10)}, ${pages.length} pages checked.\n\n${table(["Level", "Page", "What", "Before", "Now"], drift.map((d) => [d.severity, d.url, d.field, d.before.slice(0, 120), d.after.slice(0, 120)]))}${notes(errors)}`;
    return {
      status: "ok",
      summary: `${drift.length} SEO change(s) on ${host}${critical ? `, ${critical} critical` : ""}: ${drift[0].field} on ${path(drift[0].url)}`,
      data: { ...base, ...(await report(c, `SEO changes: ${host} (${today()})`, md)) },
    };
  },
};

// The Intelligence Bot's market-signal tools: keyword universe, competitor
// pricing, sitemap changes and content gaps, news/mention spikes, community
// listening and hiring signals. Network + parsing live in
// lib/intelligence/signals-fetch.ts and the pure modules it uses; this file adds
// snapshots (intel_snapshots), diffs against the last run and a Markdown report.
// Every number in a summary is computed here, never by a model.
import { getSupabase } from "@/lib/supabase/server";
import { ingestDocument } from "@/lib/knowledge/ingest";
import type { ToolCtx } from "@/lib/agents/registry";
import { contentSha256 } from "@/lib/intelligence/competitors";
import {
  collectKeywords,
  collectPricing,
  collectSitemap,
  collectNews,
  collectCommunity,
  collectHiring,
  domainOf,
} from "@/lib/intelligence/signals-fetch";
import { diffPricing, type PricePlan } from "@/lib/intelligence/pricing";
import { diffSitemaps, nextSitemapSnapshot, sitemapMap, contentGaps, firstSegment, trustedEntries } from "@/lib/intelligence/site-changes";
import { dedupeArticles, dailyCounts, detectSpikes, topSources, weeklyCounts } from "@/lib/intelligence/news";
import { topByEngagement, communityByPlatform, engagement } from "@/lib/intelligence/community";
import { countBy, keywordHits, diffRoles, type Ats, type Role } from "@/lib/intelligence/hiring";

type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };

function requireCtx(ctx?: ToolCtx): ToolCtx {
  if (!ctx) throw new Error("intelligence tools require businessId and taskId");
  return ctx;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const clampInt = (v: unknown, def: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};

type Snapshot = { data: Record<string, unknown>; content_hash: string; captured_at: string };

export async function lastSnapshot(businessId: string, kind: string, subject: string): Promise<Snapshot | null> {
  const { data, error } = await getSupabase()
    .from("intel_snapshots")
    .select("data, content_hash, captured_at")
    .eq("business_id", businessId)
    .eq("kind", kind)
    .eq("subject", subject)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`could not read intel_snapshots (run supabase/migrations/20261214010000_intel_signals.sql): ${error.message}`);
  return (data as Snapshot | null) ?? null;
}

// Stores a new snapshot only when the content differs from the last one.
export async function saveSnapshot(businessId: string, kind: string, subject: string, data: Record<string, unknown>, prevHash?: string): Promise<{ hash: string; saved: boolean }> {
  const hash = contentSha256(JSON.stringify(data));
  if (prevHash === hash) return { hash, saved: false };
  const { error } = await getSupabase().from("intel_snapshots").insert({ business_id: businessId, kind, subject, data, content_hash: hash });
  if (error) throw new Error(`could not save ${kind} snapshot: ${error.message}`);
  return { hash, saved: true };
}

// Saves a Markdown report as a marketing document (plus search chunks). A
// failure here is reported in the result, not thrown: the signal itself is saved.
export async function saveSignalReport(
  businessId: string,
  doc: { title: string; body: string; kind?: "other" | "pricing" | "playbook" },
): Promise<{ document_id: string | null; document_error?: string }> {
  // Same pipeline as every other document: chunks, local vectors, then the graph in the background.
  try {
    const res = await ingestDocument({
      businessId,
      title: doc.title,
      body: doc.body.slice(0, 40_000),
      kind: doc.kind ?? "other",
      scope: { department: "marketing" },
      source: { type: "agent" },
    });
    return { document_id: res.id };
  } catch (err) {
    return { document_id: null, document_error: err instanceof Error ? err.message : String(err) };
  }
}

async function trackedCompetitorDomains(businessId: string, limit: number): Promise<string[]> {
  const { data, error } = await getSupabase()
    .from("competitors")
    .select("domain")
    .eq("business_id", businessId)
    .not("domain", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`could not load tracked competitors: ${error.message}`);
  return [...new Set((data ?? []).map((r) => domainOf(String(r.domain))).filter(Boolean))];
}

function domainList(params: Record<string, unknown>, ...keys: string[]): string[] {
  const out: string[] = [];
  for (const k of keys) {
    const v = params[k];
    for (const item of Array.isArray(v) ? v : [v]) if (typeof item === "string") out.push(domainOf(item));
  }
  return [...new Set(out.filter(Boolean))];
}

const fmtPrice = (p: PricePlan) => `${p.currency} ${p.price}${p.period ? `/${p.period}` : ""}`;
const limitations = (errors: string[]) => (errors.length ? `\n## Limitations\n${errors.slice(0, 15).map((e) => `- ${e}`).join("\n")}\n` : "");

export const intelligenceSignalTools = {
  async expand_keywords(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const seed = str(params.seed) || str(params.keyword);
    if (!seed) throw new Error("expand_keywords requires a seed keyword");
    const max = clampInt(params.max, 300, 20, 500);
    const r = await collectKeywords(seed, { max });
    if (!r.keywords.length) throw new Error(`expand_keywords found no suggestions for "${seed}" (${r.errors.join("; ") || "no source answered"})`);

    const intentLine = Object.entries(r.intents).map(([k, v]) => `${k} ${v}`).join(", ");
    const md = [
      `# Keyword universe: ${seed}`,
      `${r.keywords.length} unique keywords from ${r.calls} requests (autocomplete via ${r.autocomplete_source}). Intent: ${intentLine}.`,
      `Sources: ${Object.entries(r.sources).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
      `\n## Clusters (by head term)`,
      ...r.clusters.slice(0, 25).map((c) => `### ${c.head} (${c.size})\n${c.keywords.slice(0, 15).map((k) => `- ${k}`).join("\n")}`),
      `\n## Questions\n${r.keywords.filter((k) => k.intent === "question").slice(0, 30).map((k) => `- ${k.keyword}`).join("\n") || "- none"}`,
      `\n## Comparison / alternatives\n${r.keywords.filter((k) => k.intent === "comparison").slice(0, 30).map((k) => `- ${k.keyword}`).join("\n") || "- none"}`,
      `\n_No search volumes: autocomplete shows what people type, not how often. Validate priorities with Search Console or a volume source._`,
      limitations(r.errors),
    ].join("\n");
    const prev = await lastSnapshot(businessId, "keywords", seed.toLowerCase());
    const prevSet = new Set(((prev?.data.keywords as string[] | undefined) ?? []).map(String));
    const newSinceLast = prev ? r.keywords.filter((k) => !prevSet.has(k.keyword)).map((k) => k.keyword) : [];
    await saveSnapshot(businessId, "keywords", seed.toLowerCase(), { keywords: r.keywords.map((k) => k.keyword).sort() }, prev?.content_hash);
    const doc = await saveSignalReport(businessId, { title: `Keyword universe: ${seed}`, body: md, kind: "playbook" });

    return {
      status: "ok",
      summary: `Expanded "${seed}" into ${r.keywords.length} keywords in ${r.clusters.length} clusters (${intentLine}) from ${r.calls} requests via ${r.autocomplete_source}${prev ? `; ${newSinceLast.length} new since last run` : ""}`,
      data: {
        seed,
        total: r.keywords.length,
        intents: r.intents,
        sources: r.sources,
        autocomplete_source: r.autocomplete_source,
        clusters: r.clusters.slice(0, 30),
        keywords: r.keywords,
        new_since_last: newSinceLast.slice(0, 50),
        errors: r.errors,
        ...doc,
      },
    };
  },

  async track_competitor_pricing(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const input = str(params.url) || str(params.domain);
    if (!input) throw new Error("track_competitor_pricing requires a url or domain");
    const r = await collectPricing(input, { history: params.history === true || params.history === "true" });
    const name = str(params.name) || r.domain;

    let diff = null;
    let prevDate: string | null = null;
    if (r.plans.length) {
      const prev = await lastSnapshot(businessId, "pricing", r.domain);
      if (prev) {
        diff = diffPricing((prev.data.plans as PricePlan[]) ?? [], r.plans);
        prevDate = prev.captured_at.slice(0, 10);
      }
      await saveSnapshot(businessId, "pricing", r.domain, { url: r.pricing_url, plans: r.plans }, prev?.content_hash);
    }
    const historyChanges = r.history.slice(1).map((h, i) => ({ from: r.history[i].date, to: h.date, ...diffPricing(r.history[i].plans, h.plans) }));

    const md = [
      `# Pricing: ${name}`,
      `Page: ${r.pricing_url ?? "not found"} · extraction: ${r.method} · ${r.plans.length} price point(s)`,
      r.note ? `\n> ${r.note}` : "",
      r.plans.length ? `\n| Plan | Price | Source |\n|---|---|---|\n${r.plans.map((p) => `| ${p.name} | ${fmtPrice(p)} | ${p.source} |`).join("\n")}` : "",
      diff
        ? `\n## Since ${prevDate}\n- New: ${diff.added.map((p) => `${p.name} ${fmtPrice(p)}`).join("; ") || "none"}\n- Removed: ${diff.removed.map((p) => `${p.name} ${fmtPrice(p)}`).join("; ") || "none"}\n- Changed: ${diff.changed.map((c) => `${c.name} ${c.from} → ${c.to} ${c.currency} (${c.pct > 0 ? "+" : ""}${c.pct}%)`).join("; ") || "none"}`
        : "",
      r.history.length
        ? `\n## Wayback Machine history (${r.history.length} captures)\n${r.history.map((h) => `- ${h.date}: ${h.plans.length ? h.plans.slice(0, 6).map((p) => `${p.name} ${fmtPrice(p)}`).join("; ") : "no prices in archived HTML"}`).join("\n")}\n${historyChanges.filter((c) => c.changed.length).map((c) => `- ${c.from} → ${c.to}: ${c.changed.map((x) => `${x.name} ${x.from}→${x.to} (${x.pct}%)`).join("; ")}`).join("\n")}`
        : "",
      limitations(r.errors),
    ].join("\n");
    const doc = params.report === false ? {} : await saveSignalReport(businessId, { title: `Pricing: ${name}`, body: md, kind: "pricing" });

    const summary = r.plans.length
      ? `${name}: ${r.plans.length} price point(s) on ${r.pricing_url} (${r.method}), ${r.plans.slice(0, 4).map((p) => `${p.name} ${fmtPrice(p)}`).join("; ")}` +
        (diff ? `; since ${prevDate}: +${diff.added.length} new, -${diff.removed.length} removed, ${diff.changed.length} price change(s)` : "; baseline saved") +
        (r.history.length ? `; ${r.history.length} Wayback captures checked` : "")
      : `${name}: ${r.note}${r.pricing_url ? ` (${r.pricing_url})` : ""}`;
    // New for SEO/Creative only when prices were found and are a first baseline or differ from the last run.
    const changed = r.plans.length > 0 && (!diff || diff.added.length + diff.removed.length + diff.changed.length > 0);
    return { status: "ok", summary, data: { ...r, name, changed, diff, previous_snapshot: prevDate, history_changes: historyChanges, ...doc } };
  },

  async detect_site_changes(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    let domains = domainList(params, "domain", "domains", "url");
    if (!domains.length) domains = await trackedCompetitorDomains(businessId, 10);
    if (!domains.length) throw new Error("detect_site_changes needs {domain} or {domains}, or tracked competitors (run analyze_competitors first)");

    const results: Array<Record<string, unknown>> = [];
    const mdParts: string[] = [];
    for (const domain of domains.slice(0, 10)) {
      try {
        const s = await collectSitemap(domain);
        if (!s.entries.length) {
          results.push({ domain, error: `no sitemap URLs found (checked ${s.sitemaps_checked.length} file(s))`, errors: s.errors });
          mdParts.push(`## ${domain}\nNo sitemap URLs found (checked: ${s.sitemaps_checked.join(", ") || "none reachable"}).`);
          continue;
        }
        // A failed sitemap file or the URL cap leaves URLs unread: they are not
        // "removed", and the previous baseline keeps them for the next run.
        const complete = !s.failed.length && !s.truncated;
        const prev = await lastSnapshot(businessId, "sitemap", domain);
        const prevUrls = prev ? ((prev.data.urls as Record<string, string>) ?? {}) : null;
        // A baseline stays "partial" until one run has read every sitemap file.
        const prevPartial = prev?.data.complete === false;
        const diff = prevUrls ? diffSitemaps(prevUrls, prevPartial ? trustedEntries(prevUrls, prev!.captured_at, s.entries) : s.entries, complete) : null;
        const map = nextSitemapSnapshot(prevUrls, s.entries, complete);
        const snap = await saveSnapshot(businessId, "sitemap", domain, { urls: map, complete: complete || (!!prev && !prevPartial) }, prev?.content_hash);
        const read = Object.keys(sitemapMap(s.entries));
        const sections: Record<string, number> = {};
        for (const loc of read) sections[firstSegment(loc)] = (sections[firstSegment(loc)] ?? 0) + 1;
        const siteLimits = [
          ...s.failed,
          ...(s.truncated ? [`sitemap read stopped at the URL or file cap (${read.length} URLs read)`] : []),
          ...(complete ? [] : ["removed URLs are not reported for this run: unread files could still list them"]),
          ...(prevPartial ? ["the earlier read was incomplete, so only pages the site dates after it are counted as new"] : []),
        ];
        const topSections = Object.entries(sections).sort((a, b) => b[1] - a[1]).slice(0, 10);
        results.push({
          domain,
          urls: read.length,
          truncated: s.truncated,
          complete,
          baseline: !prev,
          since: prev?.captured_at.slice(0, 10) ?? null,
          added: diff?.added.length ?? 0,
          removed: diff?.removed.length ?? 0,
          updated: diff?.updated.length ?? 0,
          by_section: diff?.by_section ?? {},
          added_urls: diff?.added.slice(0, 50) ?? [],
          removed_urls: diff?.removed.slice(0, 30) ?? [],
          updated_urls: diff?.updated.slice(0, 30) ?? [],
          top_sections: topSections,
          snapshot_saved: snap.saved,
          errors: s.errors,
          failed: s.failed,
          limitations: siteLimits,
        });
        mdParts.push(
          [
            `## ${domain}`,
            `${read.length} URLs in sitemap${s.truncated ? " (capped)" : ""}${s.failed.length ? `, ${s.failed.length} sitemap file(s) unreadable` : ""}. Sections: ${topSections.map(([k, v]) => `${k} ${v}`).join(", ")}.`,
            diff
              ? `Since ${prev!.captured_at.slice(0, 10)}: +${diff.added.length} new, -${diff.removed.length} removed, ${diff.updated.length} updated (lastmod).\n${Object.entries(diff.by_section)
                  .sort((a, b) => b[1].added + b[1].updated - (a[1].added + a[1].updated))
                  .slice(0, 10)
                  .map(([sec, c]) => `- ${sec}: +${c.added} / -${c.removed} / ~${c.updated}`)
                  .join("\n")}\n${diff.added.slice(0, 20).map((u) => `  - new: ${u}`).join("\n")}`
              : "Baseline captured; changes show from the next run.",
            siteLimits.length ? `Limitations:\n${siteLimits.slice(0, 10).map((e) => `- ${e}`).join("\n")}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        );
      } catch (err) {
        results.push({ domain, error: err instanceof Error ? err.message : String(err) });
      }
    }
    const ok = results.filter((r) => !("error" in r));
    if (!ok.length) throw new Error(`detect_site_changes could not read any sitemap: ${results.map((r) => `${r.domain}: ${r.error}`).join("; ")}`);
    // Something for SEO/Creative to act on: a first baseline or any URL change.
    const changed = ok.some((r) => r.baseline || Number(r.added) + Number(r.removed) + Number(r.updated) > 0);
    const partial = ok.filter((r) => r.complete === false).length;
    const doc = params.report === false ? {} : await saveSignalReport(businessId, { title: `Site changes: ${domains.slice(0, 3).join(", ")}${domains.length > 3 ? "…" : ""}`, body: `# Competitor site changes (sitemaps)\n\n${mdParts.join("\n\n")}` });
    return {
      status: "ok",
      summary: `Checked ${results.length} sitemap(s): ${ok.map((r) => (r.baseline ? `${r.domain} baseline ${r.urls} URLs` : `${r.domain} +${r.added}/-${r.removed}/~${r.updated}`)).join("; ")}${results.length > ok.length ? `; ${results.length - ok.length} without sitemap` : ""}${partial ? `; ${partial} read only partly (removals not counted)` : ""}`,
      data: { changed, sites: results, ...doc },
    };
  },

  async content_gap_analysis(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const ours = domainOf(str(params.our_domain) || str(params.own_url) || str(params.domain));
    if (!ours) throw new Error("content_gap_analysis requires our_domain (the company's own site)");
    let comps = domainList(params, "competitor_domains", "competitors").filter((d) => d !== ours);
    if (!comps.length) comps = (await trackedCompetitorDomains(businessId, 8)).filter((d) => d !== ours);
    if (!comps.length) throw new Error("content_gap_analysis needs competitor_domains or tracked competitors");

    const own = await collectSitemap(ours, { maxUrls: 20_000 });
    if (!own.entries.length) throw new Error(`no sitemap URLs found for ${ours}; cannot tell what we already cover`);
    const compData: Array<{ domain: string; entries: typeof own.entries; urls: number }> = [];
    const errors: string[] = [...own.errors.map((e) => `${ours}: ${e}`)];
    // Unread URLs of ours can make a topic we cover look like a gap.
    if (own.failed.length || own.truncated) errors.unshift(`our sitemap was read only partly (${own.entries.length} URLs): some gaps below may already be covered`);
    for (const d of comps.slice(0, 8)) {
      try {
        const s = await collectSitemap(d, { maxUrls: 20_000 });
        if (s.entries.length) {
          compData.push({ domain: d, entries: s.entries, urls: s.entries.length });
          errors.push(...s.failed.map((e) => `${d} (partly read): ${e}`));
        }
        // Say why (robots.txt or sitemap 403, timeout...) instead of only "none found".
        else errors.push(`${d}: no sitemap URLs found${s.errors.length ? ` (${s.errors.slice(0, 3).join("; ")})` : ""}`);
      } catch (err) {
        errors.push(`${d}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (!compData.length) throw new Error(`no competitor sitemaps could be read: ${errors.join("; ")}`);
    const minCompetitors = clampInt(params.min_competitors, 2, 1, 8);
    const gaps = contentGaps(own.entries, compData, { minCompetitors, limit: 40 });
    const effectiveMin = Math.min(minCompetitors, compData.length);

    const md = [
      `# Content gap: ${ours} vs ${compData.map((c) => c.domain).join(", ")}`,
      `Our sitemap: ${own.entries.length} URLs. Competitors: ${compData.map((c) => `${c.domain} ${c.urls}`).join(", ")}.`,
      `Topics = words and two-word phrases from URL slugs (and sitemap titles) used by at least ${effectiveMin} competitor(s) and absent from our URLs.`,
      gaps.length
        ? `\n| Topic | Competitors | Mentions | Example |\n|---|---|---|---|\n${gaps.map((g) => `| ${g.term} | ${g.competitors.length} (${g.competitors.join(", ")}) | ${g.competitor_freq} | ${g.examples[0]} |`).join("\n")}`
        : "\nNo shared competitor topics missing from our sitemap.",
      `\n_A gap here means no URL slug of ours uses the phrase; a page may still cover it under another name. Check before writing._`,
      limitations(errors),
    ].join("\n");
    await saveSnapshot(businessId, "content_gap", ours, { competitors: compData.map((c) => c.domain), gaps });
    const doc = await saveSignalReport(businessId, { title: `Content gap: ${ours}`, body: md, kind: "playbook" });
    return {
      status: "ok",
      summary: `${gaps.length} topic gap(s) for ${ours} vs ${compData.length} competitor sitemap(s)${
        effectiveMin < minCompetitors ? ` (only ${compData.length} of ${comps.slice(0, 8).length} competitor sitemaps readable, so gaps come from ${compData.length === 1 ? "a single site" : "fewer sites"} than the ${minCompetitors} asked)` : ""
      }${gaps.length ? `; top: ${gaps.slice(0, 5).map((g) => `${g.term} (${g.competitors.length})`).join(", ")}` : ""}${errors.length ? `; ${errors.length} limitation(s) noted` : ""}`,
      data: { our_domain: ours, our_urls: own.entries.length, competitors: compData.map((c) => ({ domain: c.domain, urls: c.urls })), gaps, errors, ...doc },
    };
  },

  async monitor_news_and_mentions(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const query = str(params.query) || str(params.brand) || str(params.name);
    if (!query) throw new Error("monitor_news_and_mentions requires a query (brand or competitor name)");
    const days = clampInt(params.days, 30, 1, 90);
    const r = await collectNews(query, days);
    const articles = dedupeArticles(r.articles).sort((a, b) => b.published_at.localeCompare(a.published_at));
    if (!articles.length && r.errors.filter((e) => /^(google news|gdelt artlist):/.test(e)).length === 2) {
      throw new Error(`monitor_news_and_mentions: no source answered (${r.errors.join("; ")})`);
    }
    const daily = dailyCounts(articles.map((a) => a.published_at).filter(Boolean), days);
    const spikes = detectSpikes(daily, { window: 7, threshold: 2, minStd: 1, minValue: 2 });
    const volumeSpikes = detectSpikes(r.gdelt_timeline, { window: 7, threshold: 2, minStd: 0.0001 });
    const sources = topSources(articles);

    const subject = query.toLowerCase();
    const prev = await lastSnapshot(businessId, "news", subject);
    const prevUrls = new Set(((prev?.data.urls as string[] | undefined) ?? []).map(String));
    const fresh = prev ? articles.filter((a) => !prevUrls.has(a.url)) : [];
    await saveSnapshot(businessId, "news", subject, { urls: articles.map((a) => a.url).slice(0, 500) }, prev?.content_hash);

    const md = [
      `# News & mentions: ${query} (last ${days} days)`,
      `${articles.length} unique articles (Google News ${r.counts.google_news}, GDELT ${r.counts.gdelt}, before dedupe).${prev ? ` ${fresh.length} new since ${prev.captured_at.slice(0, 10)}.` : ""}`,
      `\n## Spikes (z ≥ 2 vs trailing 7-day mean)\n${spikes.map((s) => `- ${s.date}: ${s.value} articles (trailing mean ${s.trailing_mean}, z ${s.z})`).join("\n") || "- none in article counts"}\n${volumeSpikes.map((s) => `- GDELT volume ${s.date}: ${s.value}% of monitored coverage (mean ${s.trailing_mean}, z ${s.z})`).join("\n")}`,
      `\n## Top sources\n${sources.map((s) => `- ${s.source}: ${s.count}`).join("\n") || "- none"}`,
      `\n## Latest articles\n${articles.slice(0, 25).map((a) => `- ${a.published_at.slice(0, 10)} · ${a.source} · [${a.title}](${a.url})`).join("\n") || "- none"}`,
      limitations(r.errors),
    ].join("\n");
    const doc = params.report === false ? {} : await saveSignalReport(businessId, { title: `News & mentions: ${query}`, body: md });
    return {
      status: "ok",
      summary: `${articles.length} unique article(s) about "${query}" in ${days} days (Google News ${r.counts.google_news}, GDELT ${r.counts.gdelt}); ${spikes.length} spike day(s)${spikes.length ? ` (${spikes.map((s) => `${s.date}: ${s.value}`).join(", ")})` : ""}${prev ? `; ${fresh.length} new since last run` : ""}`,
      data: {
        query,
        days,
        // New for SEO/Creative: articles on a first run, or articles not seen last run.
        changed: prev ? fresh.length > 0 : articles.length > 0,
        total: articles.length,
        counts: r.counts,
        daily,
        spikes,
        gdelt_volume: r.gdelt_timeline,
        gdelt_volume_spikes: volumeSpikes,
        top_sources: sources,
        articles: articles.slice(0, 60),
        new_since_last: fresh.slice(0, 30),
        errors: r.errors,
        ...doc,
      },
    };
  },

  async listen_community(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const query = str(params.query);
    if (!query) throw new Error("listen_community requires a query");
    const days = clampInt(params.days, 30, 1, 365);
    const r = await collectCommunity(query, days);
    if (!r.posts.length && r.errors.length) throw new Error(`listen_community: no source answered (${r.errors.join("; ")})`);
    const weekly = weeklyCounts(r.posts.map((p) => p.created_at));
    const top = topByEngagement(r.posts, 10);
    const byPlatform = communityByPlatform(r.posts);

    const subject = query.toLowerCase();
    const prev = await lastSnapshot(businessId, "community", subject);
    const prevIds = new Set(((prev?.data.ids as string[] | undefined) ?? []).map(String));
    const fresh = prev ? r.posts.filter((p) => !prevIds.has(p.id)) : [];
    await saveSnapshot(businessId, "community", subject, { ids: r.posts.map((p) => p.id).slice(0, 1000) }, prev?.content_hash);

    const md = [
      `# Community listening: ${query} (last ${days} days)`,
      `${r.posts.length} posts/comments (${Object.entries(byPlatform).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}). Reddit: ${r.reddit === "not_configured" ? "not configured (set REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET)" : r.reddit}.`,
      `\n## Weekly volume\n${weekly.map((w) => `- week of ${w.week}: ${w.value}`).join("\n") || "- none"}`,
      `\n## Top by engagement (points + comments)\n${top.map((p) => `- ${engagement(p)} · ${p.community} · [${p.title || p.text.slice(0, 80)}](${p.thread_url})${p.type === "comment" ? ` — "${p.text.slice(0, 200)}"` : ""}`).join("\n") || "- none"}`,
      `\n## Latest\n${r.posts.slice(0, 20).map((p) => `- ${p.created_at.slice(0, 10)} · ${p.community} · ${p.type}: ${p.title || ""} ${p.text ? `— ${p.text.slice(0, 160)}` : ""} (${p.thread_url})`).join("\n")}`,
      limitations(r.errors),
    ].join("\n");
    const doc = await saveSignalReport(businessId, { title: `Community: ${query}`, body: md });
    return {
      status: "ok",
      summary: `${r.posts.length} community post(s)/comment(s) for "${query}" in ${days} days (${Object.entries(byPlatform).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}; Reddit ${r.reddit})${prev ? `; ${fresh.length} new since last run` : ""}`,
      data: { query, days, total: r.posts.length, by_platform: byPlatform, weekly, top, posts: r.posts.slice(0, 60), new_since_last: fresh.slice(0, 30), reddit: r.reddit, errors: r.errors, ...doc },
    };
  },

  async hiring_signals(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const input = str(params.url) || str(params.domain);
    const ats = str(params.ats).toLowerCase();
    const token = str(params.token);
    const board = token && ["greenhouse", "lever", "ashby"].includes(ats) ? { ats: ats as Ats, token } : undefined;
    if (!input && !board) throw new Error("hiring_signals requires a url or domain (or {ats, token})");
    const r = await collectHiring(input, { board });
    const subject = r.domain || `${board!.ats}:${board!.token}`;
    const name = str(params.name) || subject;

    if (!r.boards.length) {
      return {
        status: "ok",
        summary: `No public Greenhouse, Lever or Ashby job board found for ${name} (checked ${r.pages_checked.length} page(s)); hiring data is not available from these sources`,
        data: { domain: r.domain, boards: [], pages_checked: r.pages_checked, errors: r.errors },
      };
    }
    const roles = r.roles;
    const byDept = countBy(roles, "department");
    const byLoc = countBy(roles, "location");
    const remote = roles.filter((x) => x.remote).length;
    const hits = keywordHits(roles);
    const prev = await lastSnapshot(businessId, "hiring", subject);
    const diff = prev ? diffRoles((prev.data.roles as Role[]) ?? [], roles) : null;
    await saveSnapshot(businessId, "hiring", subject, { roles: [...roles].sort((a, b) => a.id.localeCompare(b.id)) }, prev?.content_hash);

    const md = [
      `# Hiring signals: ${name}`,
      `Boards: ${r.boards.map((b) => `${b.ats}/${b.token} (${b.roles} roles, found on ${b.found_on})`).join("; ")}.`,
      `${roles.length} open roles, ${remote} remote.`,
      `\n## By department\n${byDept.map((d) => `- ${d.name}: ${d.count}`).join("\n")}`,
      `\n## By location\n${byLoc.map((d) => `- ${d.name}: ${d.count}`).join("\n")}`,
      `\n## Keyword signals (title + department)\n${Object.entries(hits).map(([k, v]) => `- ${k}: ${v.count}${v.examples.length ? ` (e.g. ${v.examples.join("; ")})` : ""}`).join("\n")}`,
      diff
        ? `\n## Since ${prev!.captured_at.slice(0, 10)}\n- Opened: ${diff.opened.length}${diff.opened.length ? ` (${diff.opened.slice(0, 10).map((x) => x.title).join("; ")})` : ""}\n- Closed: ${diff.closed.length}${diff.closed.length ? ` (${diff.closed.slice(0, 10).map((x) => x.title).join("; ")})` : ""}\n- New locations: ${diff.new_locations.join(", ") || "none"}`
        : "\nBaseline captured; opened/closed roles show from the next run.",
      limitations(r.errors),
    ].join("\n");
    const doc = await saveSignalReport(businessId, { title: `Hiring signals: ${name}`, body: md });
    return {
      status: "ok",
      summary: `${name}: ${roles.length} open role(s) on ${r.boards.map((b) => b.ats).join("+")}, ${remote} remote; top departments ${byDept.slice(0, 3).map((d) => `${d.name} ${d.count}`).join(", ")}; AI ${hits.ai.count}, sales ${hits.sales.count}, enterprise ${hits.enterprise.count}${diff ? `; since last run +${diff.opened.length} opened, -${diff.closed.length} closed` : "; baseline saved"}`,
      data: {
        domain: r.domain,
        boards: r.boards,
        total: roles.length,
        remote,
        by_department: byDept,
        by_location: byLoc,
        keyword_hits: hits,
        diff: diff ? { opened: diff.opened.slice(0, 30), closed: diff.closed.slice(0, 30), new_locations: diff.new_locations } : null,
        roles: roles.slice(0, 100),
        errors: r.errors,
        ...doc,
      },
    };
  },
};

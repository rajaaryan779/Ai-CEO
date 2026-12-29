import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { hasContentChanged } from "@/lib/intelligence/competitors";
import { rankMarketGaps, type MarketGapInput } from "@/lib/intelligence/odi";
import { webSearch } from "@/lib/intelligence/web-search";
import { crawlWebsite, isPublicHttpsUrl, type CrawledPage } from "@/lib/intelligence/crawler";
import { saveDeliverableFile } from "@/lib/intelligence/deliverables";
import {
  competitorFactsForModel,
  competitorReportMarkdown,
  normalizeSiteUrl,
  pageSnapshotText,
  runCompetitorAnalysis,
  type CompetitorInput,
} from "@/lib/intelligence/competitor-report";
import { hostOf } from "@/lib/intelligence/competitor-analysis";
import { generateJsonForAgent, generateTextForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { z } from "zod";
import { ingestDocument } from "@/lib/knowledge/ingest";
import { isCitableSource } from "@/lib/marketing/claims";

type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };

const BOT_ID = "intel";
const KPI_DRIVER_TYPES = ["north_star", "breadth", "depth", "frequency", "quality"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireCtx(ctx?: ToolCtx): ToolCtx {
  if (!ctx) throw new Error("intelligence tools require businessId and taskId");
  return ctx;
}

// Saves a marketing document and indexes it (chunks + local embeddings, graph
// after), so it shows up in the department's Database & RAG tab and in
// knowledge retrieval for later tasks.
async function saveDocument(businessId: string, doc: { title: string; kind: string; body: string; version?: number }) {
  const res = await ingestDocument({ businessId, ...doc, scope: { department: "marketing" }, source: { type: "agent" } });
  if (res.index_status === "failed") throw new Error(`could not index document "${doc.title}": ${res.error}`);
  return { id: res.id, chunks: res.chunks };
}

// Model spend from inside a tool, counted against the Intelligence Bot's budget.
async function logLlmCost(businessId: string, taskId: string, costUsd: number, purpose: string, usage: Record<string, unknown> = {}) {
  if (!(costUsd > 0) && Object.keys(usage).length === 0) return;
  await getSupabase().from("events").insert({
    business_id: businessId,
    task_id: UUID_RE.test(taskId) ? taskId : null,
    agent: "marketing",
    type: "llm_call",
    payload: { cost_usd: costUsd, purpose, bot_id: BOT_ID, ...usage },
  });
}

// Long write-ups over a lot of evidence take longer than a chat reply: give the model at least this long.
const SYNTHESIS_TIMEOUT_SEC = 300;

// Grounded write-up from the Intelligence Bot's model. text is null when the model failed;
// error then says why (timeout, auth, empty reply), so the tool's summary can report it.
async function synthesize(
  businessId: string,
  taskId: string,
  purpose: string,
  system: string,
  evidence: string,
): Promise<{ text: string | null; error?: string }> {
  try {
    const resolved = await resolveAgentModelConfig(businessId, `marketing:${BOT_ID}`);
    const modelCfg = { ...resolved, timeoutSec: Math.max(resolved.timeoutSec, SYNTHESIS_TIMEOUT_SEC) };
    const text = await generateTextForAgent(modelCfg, system, evidence, (costUsd, usage) =>
      logLlmCost(businessId, taskId, costUsd, purpose, usage as unknown as Record<string, unknown>),
    );
    return text.trim() ? { text: text.trim() } : { text: null, error: "the model returned an empty reply" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { text: null, error: /abort|timeout|timed out/i.test(msg) ? `the model timed out (${msg.slice(0, 80)})` : msg.slice(0, 160) };
  }
}

// The Intelligence Bot's own saved research (reports, crawls, review evidence),
// newest first, as grounding for the synthesis tools when they get no inputs.
async function recentResearch(businessId: string, maxChars = 24_000): Promise<string> {
  const supabase = getSupabase();
  const [docs, reviews] = await Promise.all([
    supabase
      .from("documents")
      .select("title, kind, body, created_at")
      .eq("business_id", businessId)
      .eq("department", "marketing")
      .neq("kind", "messaging")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("events")
      .select("payload, created_at")
      .eq("business_id", businessId)
      .eq("type", "market_reviews_mined")
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  const parts: string[] = [];
  for (const d of docs.data ?? []) {
    parts.push(`# ${d.title} (${String(d.kind)}, ${String(d.created_at).slice(0, 10)})\n${String(d.body ?? "").slice(0, 5000)}`);
  }
  for (const r of reviews.data ?? []) {
    const p = r.payload as { competitor_name?: string; evidence?: Array<{ url?: string; title?: string; snippet?: string }> };
    const lines = (p.evidence ?? []).map((e) => `- ${e.title ?? ""} (${e.url ?? ""}): ${e.snippet ?? ""}`);
    if (lines.length) parts.push(`# Review evidence: ${p.competitor_name ?? ""}\n${lines.join("\n")}`);
  }
  return parts.join("\n\n").slice(0, maxChars);
}

async function generateFromResearch<T>(businessId: string, taskId: string, purpose: string, schema: z.ZodType<T>, system: string, evidence: string): Promise<T> {
  const modelCfg = await resolveAgentModelConfig(businessId, `marketing:${BOT_ID}`);
  return generateJsonForAgent(modelCfg, schema, system, evidence, (costUsd, usage) =>
    logLlmCost(businessId, taskId, costUsd, purpose, usage as unknown as Record<string, unknown>),
  );
}

const DraftGapsSchema = z.object({
  gaps: z
    .array(
      z.object({
        job_statement: z.string().min(5),
        segment: z.string().min(2),
        importance: z.coerce.number(),
        satisfaction: z.coerce.number(),
        search_keyword: z.string().nullish(),
      }),
    )
    .min(1)
    .max(10),
});

const DraftMessagingSchema = z.object({
  title: z.string().min(3),
  body: z.string().min(50),
  claims: z
    .array(z.object({ claim_text: z.string(), metric_value: z.string().nullish(), source_ref: z.string() }))
    .default([]),
});

async function ownWebsite(businessId: string): Promise<string | null> {
  const { data } = await getSupabase().from("businesses").select("profile").eq("id", businessId).maybeSingle();
  const site = (data?.profile as { website?: unknown } | null)?.website;
  return typeof site === "string" && site.trim() ? site.trim() : null;
}

function pageDigest(p: CrawledPage): string {
  return p.status === "ok"
    ? `## ${p.title || p.url} (${p.url})\nPage type: ${p.page_type ?? "?"} · ${p.word_count ?? 0} words · schema: ${(p.schema_types ?? []).join(", ") || "none"}\nHeadings: ${(p.headings ?? []).join(" | ")}\nCTAs: ${(p.cta_texts ?? []).join(" | ") || "none"}\n${p.text_excerpt ?? ""}`
    : `## ${p.url}\nStatus: ${p.status} (${p.error ?? ""})`;
}

const snapshotText = pageSnapshotText;

function headingsOf(snapshot: string | null | undefined): string[] {
  const line = (snapshot ?? "").split("\n").find((l) => l.startsWith("Headings: "));
  return line ? line.slice("Headings: ".length).split(" | ").filter(Boolean) : [];
}

const MAX_MONITORED = 10;
// Independent B2B/consumer review sites (host, without www.).
const REVIEW_PLATFORM = /(^|\.)(g2\.com|capterra\.[a-z.]+|trustpilot\.com|clutch\.co|goodfirms\.co|getapp\.com|softwareadvice\.com|trustradius\.com|sitejabber\.com|gartner\.com)$/;

export const intelligenceTools = {
  async ingest_product_surface(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const url = typeof params.url === "string" ? params.url.trim() : "";
    let body = typeof params.summary === "string" ? params.summary.trim() : "";
    let title = typeof params.title === "string" && params.title.trim() ? params.title.trim() : url || "Product surface";

    if (url && isPublicHttpsUrl(url) && !body) {
      const crawl = await crawlWebsite({ url, maxPages: 1, maxDepth: 0 });
      const page = crawl.pages.find((p) => p.status === "ok");
      if (page) {
        body = pageDigest(page);
        if (!params.title && page.title) title = page.title;
      }
    }
    if (!body) throw new Error("ingest_product_surface requires a summary or a reachable public https url");

    const doc = await saveDocument(businessId, { title, kind: "sop", body: body.slice(0, 20_000) });
    return { status: "ok", summary: `Ingested "${title}" (${doc.chunks} chunks)`, data: { document_id: doc.id, chunks: doc.chunks } };
  },

  async monitor_competitors(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const urlParam = typeof params.url === "string" ? params.url.trim() : "";
    const domain = (String(params.domain ?? "").trim() || hostOf(urlParam) || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    const name = String(params.name ?? "").trim() || domain;

    // No competitor named: re-check every tracked one (most recent first).
    if (!domain) {
      const { data: tracked, error } = await getSupabase()
        .from("competitors")
        .select("name, domain")
        .eq("business_id", businessId)
        .not("domain", "is", null)
        .order("created_at", { ascending: false })
        .limit(MAX_MONITORED);
      if (error) throw new Error(`could not load tracked competitors: ${error.message}`);
      if (!tracked?.length) {
        throw new Error("no competitors are tracked yet: run analyze_competitors first, or pass {name, domain} for one competitor");
      }
      const results = [];
      for (const c of tracked) {
        try {
          const r = await intelligenceTools.monitor_competitors({ name: c.name, domain: c.domain }, ctx);
          results.push({ name: c.name, domain: c.domain, summary: r.summary, ...(r.data as Record<string, unknown>) });
        } catch (err) {
          results.push({ name: c.name, domain: c.domain, error: err instanceof Error ? err.message : String(err) });
        }
      }
      const changed = results.filter((r) => (r as { changed?: boolean }).changed).length;
      const failed = results.filter((r) => "error" in r).length;
      if (failed === results.length) {
        throw new Error(`could not check any tracked competitor: ${results.map((r) => `${r.domain}: ${(r as { error?: string }).error}`).join("; ")}`);
      }
      return {
        status: "ok",
        summary: `Checked ${results.length} tracked competitor(s): ${changed} changed, ${results.length - changed - failed} unchanged${failed ? `, ${failed} unreachable` : ""}`,
        data: { changed: changed > 0, competitors: results },
      };
    }
    const url = urlParam || `https://${domain}/`;

    let snapshot = typeof params.summary === "string" ? params.summary.trim() : "";
    let tech: string[] = [];
    if (!snapshot && isPublicHttpsUrl(url)) {
      const crawl = await crawlWebsite({ url, maxPages: 1, maxDepth: 0 });
      const page = crawl.pages[0];
      if (page?.status === "ok") snapshot = snapshotText(page);
      else if (page) throw new Error(`could not read ${url}: ${page.status}${page.error ? ` (${page.error})` : ""}`);
      tech = crawl.tech;
    }
    if (!snapshot) throw new Error(`monitor_competitors could not read ${url}; pass a summary of the page instead`);

    const supabase = getSupabase();
    const { data: comp, error } = await supabase
      .from("competitors")
      .upsert({ business_id: businessId, name, domain }, { onConflict: "business_id,domain" })
      .select("id")
      .single();
    if (error) throw new Error(`could not upsert competitor: ${error.message}`);

    // Homepage checks compare against the latest snapshot (analyze_competitors may
    // have stored it under www. or a redirect target); a given url compares to itself.
    let prevQuery = supabase.from("competitor_snapshots").select("content_hash, summary, captured_at").eq("competitor_id", comp.id);
    if (urlParam) prevQuery = prevQuery.eq("url", url);
    const { data: prev } = await prevQuery.order("captured_at", { ascending: false }).limit(1).maybeSingle();

    const diff = hasContentChanged(prev?.content_hash, snapshot);
    if (!diff.changed) {
      return { status: "ok", summary: `No change on ${name} (${url}) since ${String(prev?.captured_at ?? "").slice(0, 10)}`, data: { competitor_id: comp.id, changed: false, tech } };
    }

    const before = headingsOf(prev?.summary);
    const after = headingsOf(snapshot);
    const added = after.filter((h) => !before.includes(h));
    const removed = before.filter((h) => !after.includes(h));

    const { error: snapError } = await supabase.from("competitor_snapshots").insert({
      competitor_id: comp.id,
      business_id: businessId,
      url,
      content_hash: diff.hash,
      summary: snapshot.slice(0, 4000),
    });
    if (snapError) throw new Error(`could not save competitor snapshot: ${snapError.message}`);

    const what = prev ? `changed (+${added.length} / -${removed.length} headings)` : "baseline captured";
    return {
      status: "ok",
      summary: `${name} ${what}`,
      data: { competitor_id: comp.id, changed: true, first_snapshot: !prev, hash: diff.hash, headings_added: added, headings_removed: removed, tech },
    };
  },

  async analyze_competitors(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    const keyword = typeof params.keyword === "string" ? params.keyword.trim() : "";
    const raw = Array.isArray(params.competitors) ? params.competitors : [];
    const competitors: CompetitorInput[] = raw
      .map((c) => (typeof c === "string" ? { url: c } : c && typeof c === "object" ? (c as CompetitorInput) : null))
      .filter((c): c is CompetitorInput => Boolean(c && typeof c.url === "string" && normalizeSiteUrl(c.url)));
    if (!keyword && competitors.length === 0) throw new Error("analyze_competitors requires a keyword or competitors[]");

    const supabase = getSupabase();
    const { data: business } = await supabase.from("businesses").select("name").eq("id", businessId).maybeSingle();
    const ownName = (business?.name as string) || "Your company";
    const ownUrl = typeof params.own_url === "string" && params.own_url.trim() ? params.own_url : await ownWebsite(businessId);

    const analysis = await runCompetitorAnalysis({
      keyword: keyword || undefined,
      competitors,
      ownUrl,
      maxCompetitors: typeof params.max_competitors === "number" ? params.max_competitors : undefined,
      maxPagesPerSite: typeof params.max_pages_per_site === "number" ? params.max_pages_per_site : undefined,
    });
    await logLlmCost(businessId, taskId, analysis.search_cost_usd, "competitor_search");

    // Track every analysed competitor, with a baseline snapshot for later diffs.
    const trackingErrors: string[] = [];
    for (const c of analysis.competitors.filter((c) => c.status === "ok")) {
      const { data: comp, error: compError } = await supabase
        .from("competitors")
        .upsert({ business_id: businessId, name: c.name, domain: c.domain }, { onConflict: "business_id,domain" })
        .select("id")
        .single();
      if (!comp) {
        trackingErrors.push(`${c.domain}: ${compError?.message ?? "not saved"}`);
        continue;
      }
      const snap = c.home_snapshot;
      if (!snap) continue;
      const { data: prev } = await supabase
        .from("competitor_snapshots")
        .select("content_hash")
        .eq("competitor_id", comp.id)
        .eq("url", c.url)
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const diff = hasContentChanged(prev?.content_hash, snap);
      if (diff.changed) {
        await supabase.from("competitor_snapshots").insert({ competitor_id: comp.id, business_id: businessId, url: c.url, content_hash: diff.hash, summary: snap.slice(0, 4000) });
      }
    }

    let markdown = competitorReportMarkdown(analysis, ownName);
    const { text: read } = await synthesize(
      businessId,
      taskId,
      "competitor_analysis",
      `You are the Intelligence Bot (Market & Product Analyst) for ${ownName}. Using ONLY the JSON fact sheet, write the "Strategic Read" of a competitor analysis in Markdown with these sections: ` +
        "### Positioning (how each competitor pitches itself, quoting their headings/CTAs), ### Where We Win, ### Where We Lose, " +
        "### Top 5 Actions (each: action, why, which gap or SERP signal it answers, owner bot: seo/creative/publisher). " +
        "Do not invent numbers, prices, customers or features that are not in the facts; say 'not publicly available' when unknown. Keep it under 600 words.",
      competitorFactsForModel(analysis, ownName),
    );
    if (read) markdown += `\n\n## Strategic Read\n\n${read}`;

    const title = `Competitor Analysis: ${keyword || analysis.competitors.map((c) => c.domain).join(", ")}`.slice(0, 140);
    const doc = await saveDocument(businessId, { title, kind: "playbook", body: markdown.slice(0, 40_000) });
    const files = [saveDeliverableFile({ format: params.format, slug: `competitor-analysis-${keyword || hostOf(analysis.competitors[0]?.url ?? "report")}`, title, markdown, jsonData: analysis })];

    const crawled = analysis.competitors.filter((c) => c.status === "ok").length;
    return {
      status: "ok",
      summary: `Analysed ${crawled}/${analysis.competitors.length} competitor(s)${keyword ? ` for "${keyword}"` : ""}: ${analysis.gaps.gaps.length} feature gap(s), ${analysis.gaps.advantages.length} advantage(s)${analysis.serp?.consensus.dominant ? `, SERP favours ${analysis.serp.consensus.dominant} pages` : ""}${trackingErrors.length ? `; could not track ${trackingErrors.length} competitor(s) for monitoring` : ""}`,
      data: {
        document_id: doc.id,
        files,
        competitors: analysis.competitors.map((c) => ({ name: c.name, domain: c.domain, status: c.status, seo_score: c.home?.seo_score ?? null, tech: c.tech })),
        gaps: analysis.gaps.gaps,
        advantages: analysis.gaps.advantages,
        serp_consensus: analysis.serp?.consensus ?? null,
        limitations: analysis.limitations,
        ...(trackingErrors.length ? { tracking_errors: trackingErrors } : {}),
      },
    };
  },

  async mine_market_reviews(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    const competitor = String(params.competitor_name ?? "").trim();
    if (!competitor) throw new Error("mine_market_reviews requires competitor_name");
    const themes = (Array.isArray(params.themes) ? params.themes : [params.themes]).map((t) => String(t ?? "").trim()).filter(Boolean);

    // Public review evidence (search snippets only; review sites are not crawled).
    const queries = [`${competitor} reviews`, `${competitor} reviews site:g2.com OR site:capterra.com OR site:trustpilot.com OR site:clutch.co`, `${competitor} complaints alternatives`];
    const batches = await Promise.all(queries.map((q) => webSearch({ query: q, maxResults: 6, allowLlmSearch: true })));
    await logLlmCost(businessId, taskId, batches.reduce((n, b) => n + b.cost_usd, 0), "review_search");
    const seen = new Set<string>();
    const evidence = batches
      .flatMap((b) => b.results)
      .filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)))
      .slice(0, 15)
      .map((r) => ({ source: hostOf(r.url), url: r.url, title: r.title, snippet: r.snippet, review_platform: REVIEW_PLATFORM.test(hostOf(r.url)) }));
    // Only independent review sites count as reviews; the vendor's own testimonials,
    // social pages and app-store listings are "other mentions".
    const reviews = evidence.filter((e) => e.review_platform);
    const limitations = [
      ...(reviews.length ? [] : ["no review-platform page (G2, Capterra, Trustpilot, Clutch, GoodFirms...) was found"]),
      ...(themes.length ? [] : ["no themes were given or extracted: the snippets are unanalysed evidence"]),
    ];

    const { error } = await getSupabase().from("events").insert({
      business_id: businessId,
      task_id: UUID_RE.test(taskId) ? taskId : null,
      agent: "marketing",
      type: "market_reviews_mined",
      payload: { competitor_name: competitor, themes, evidence, limitations, bot_id: BOT_ID },
    });
    if (error) throw new Error(`could not save review evidence: ${error.message}`);
    return {
      status: "ok",
      summary: `Collected ${reviews.length} review-platform source(s) and ${evidence.length - reviews.length} other mention(s)${themes.length ? ` and ${themes.length} theme(s)` : ""} for ${competitor}${limitations.length ? `. Limitations: ${limitations.join("; ")}` : ""}`,
      data: { competitor, themes, evidence, review_sources: reviews.length, other_mentions: evidence.length - reviews.length, limitations },
    };
  },

  async synthesize_market_gaps(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    let raw = Array.isArray(params.gaps) ? (params.gaps as MarketGapInput[]) : [];
    let drafted = false;
    if (raw.length === 0) {
      const evidence = await recentResearch(businessId);
      if (!evidence) throw new Error("synthesize_market_gaps has no gaps and no saved research yet: run analyze_competitors, deep_research or mine_market_reviews first");
      const draft = await generateFromResearch(
        businessId,
        taskId,
        "market_gap_synthesis",
        DraftGapsSchema,
        "You are the Intelligence Bot. From ONLY the research below, list 3-8 unmet customer jobs (Outcome-Driven Innovation). " +
          'Each: job_statement ("When <situation>, I want to <job>, so I can <outcome>"), segment (who), importance 1-10 and satisfaction 1-10 ' +
          "(how well current vendors serve it, judged from the evidence), and search_keyword (a phrase buyers would search). " +
          "Do not invent facts that the research does not support. JSON: {\"gaps\": [...]}",
        evidence,
      );
      raw = draft.gaps.map((g) => ({ ...g, search_keyword: g.search_keyword ?? undefined }));
      drafted = true;
    }
    const valid = raw.filter((g) => g && String(g.job_statement ?? "").trim() && String(g.segment ?? "").trim());
    if (valid.length === 0) throw new Error("synthesize_market_gaps requires gaps with job_statement and segment");

    // importance/satisfaction are stored clamped to the table's 1-10 range.
    const ranked = rankMarketGaps(valid);
    const rows = ranked.map((g) => ({
      business_id: businessId,
      job_statement: String(g.job_statement).trim(),
      segment: String(g.segment).trim(),
      importance: g.importance,
      satisfaction: g.satisfaction,
      opportunity_score: g.opportunity_score,
      search_keyword: g.search_keyword ? String(g.search_keyword).trim() : null,
    }));
    const { data, error } = await getSupabase().from("market_gaps").insert(rows).select("id, opportunity_score");
    if (error) throw new Error(`could not save market gaps: ${error.message}`);
    return {
      status: "ok",
      summary: `Saved ${rows.length} ODI-scored market gaps${drafted ? " drafted from saved research" : ""} (top: "${rows[0].job_statement}" at ${rows[0].opportunity_score})`,
      data: { gaps: data ?? [], drafted_from_research: drafted },
    };
  },

  async propose_messaging_house(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    let title = String(params.title ?? "Messaging house").trim();
    let body = String(params.body ?? "").trim();
    let claimsInput: unknown = params.claims;
    let evidenceText: string | null = null;
    const supabase = getSupabase();

    if (!body) {
      const [{ data: gaps }, research] = await Promise.all([
        supabase.from("market_gaps").select("job_statement, segment, opportunity_score").eq("business_id", businessId).order("opportunity_score", { ascending: false }).limit(5),
        recentResearch(businessId, 20_000),
      ]);
      if (!research && !gaps?.length) {
        throw new Error("propose_messaging_house has no body and no saved research yet: run analyze_competitors or synthesize_market_gaps first");
      }
      const gapText = (gaps ?? []).map((g) => `- [${g.opportunity_score}] ${g.job_statement} (${g.segment})`).join("\n");
      const evidence = `${gapText ? `# Top market gaps (ODI)\n${gapText}\n\n` : ""}${research}`;
      const draft = await generateFromResearch(
        businessId,
        taskId,
        "messaging_house",
        DraftMessagingSchema,
        "You are the Intelligence Bot. Write a Messaging House in Markdown from ONLY the evidence below: " +
          "## Umbrella Message (one sentence), ## Pillars (3, each with a headline, what it means, and proof points), " +
          "## Differentiators vs competitors, ## Objection Handling. " +
          "claims: only factual claims that appear in the evidence, each with source_ref set to the exact URL or document title it came from. " +
          'JSON: {"title": string, "body": markdown string, "claims": [{"claim_text", "metric_value"?, "source_ref"}]}',
        evidence,
      );
      title = draft.title;
      body = draft.body;
      evidenceText = evidence;
      claimsInput = draft.claims;
    }

    const [{ data: latest }, { data: titled }] = await Promise.all([
      supabase
        .from("documents")
        .select("version")
        .eq("business_id", businessId)
        .eq("kind", "messaging")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("documents").select("title").eq("business_id", businessId).limit(1000),
    ]);
    const docTitles = (titled ?? []).map((d) => String(d.title));
    // Keep only claims citing a URL from the evidence or a saved document's title
    // (a caller-supplied claim has no evidence text, so its own URL stands in).
    const claims = (Array.isArray(claimsInput) ? (claimsInput as Array<{ claim_text?: unknown; metric_value?: unknown; source_ref?: unknown }>) : [])
      .map((c) => ({ text: String(c?.claim_text ?? "").trim(), metric: c?.metric_value ? String(c.metric_value) : null, source: String(c?.source_ref ?? "").trim() }))
      .filter((c) => c.text && c.source && isCitableSource(c.source, evidenceText ?? c.source, docTitles));

    // The founder reviews the claims with the document; none count at the publish gate until it is approved.
    const claimsSection = claims.length
      ? `\n\n## Sourced claims (proposed, become active when this Messaging House is approved)\n${claims.map((c) => `- ${c.text}${c.metric ? ` [${c.metric}]` : ""} (source: ${c.source})`).join("\n")}`
      : "";
    const version = (latest?.version ?? 0) + 1;
    const doc = await saveDocument(businessId, { title, kind: "messaging", body: body + claimsSection, version });

    let claimsNote = "";
    if (claims.length) {
      const { error } = await supabase.from("claims_library").insert(
        claims.map((c) => ({
          business_id: businessId,
          claim_text: c.text,
          metric_value: c.metric,
          source_ref: c.source,
          status: "proposed",
          document_id: doc.id,
        })),
      );
      // Without the migration a claim could only be saved as active, which is exactly what must not happen.
      if (error) claimsNote = `; claims are listed in the document but not saved (apply supabase/migrations/20261219020000_claims_proposed.sql): ${error.message}`;
    }
    return {
      status: "ok",
      summary: `Proposed Messaging House v${version} with ${claims.length} sourced claim(s), awaiting founder approval${claimsNote}`,
      data: { document_id: doc.id, version, proposed_claims: claims.length, claims_saved: claims.length > 0 && !claimsNote },
    };
  },

  async define_kpi_tree(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const nodes = Array.isArray(params.nodes)
      ? (params.nodes as Array<{ name: string; metric: string; driver_type: string; target_value?: number }>)
      : [];
    if (nodes.length === 0) throw new Error("define_kpi_tree requires nodes");
    const bad = nodes.find((n) => !KPI_DRIVER_TYPES.includes(String(n.driver_type) as (typeof KPI_DRIVER_TYPES)[number]));
    if (bad) throw new Error(`define_kpi_tree: driver_type "${bad.driver_type}" must be one of ${KPI_DRIVER_TYPES.join(", ")}`);

    const { data, error } = await getSupabase()
      .from("kpi_tree_nodes")
      .insert(
        nodes.map((n) => ({
          business_id: businessId,
          name: String(n.name),
          metric: String(n.metric),
          driver_type: String(n.driver_type),
          target_value: n.target_value !== undefined && Number.isFinite(Number(n.target_value)) ? Number(n.target_value) : null,
        })),
      )
      .select("id");
    if (error) throw new Error(`could not save KPI tree nodes: ${error.message}`);
    return { status: "ok", summary: `Defined ${nodes.length} KPI tree nodes`, data: { node_ids: (data ?? []).map((r) => r.id) } };
  },

  async web_search(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    const query = typeof params.query === "string" ? params.query.trim() : "";
    if (!query) throw new Error("web_search requires a query");
    const maxResults = typeof params.max_results === "number" ? params.max_results : 8;
    const res = await webSearch({ query, maxResults, allowLlmSearch: true });
    await logLlmCost(businessId, taskId, res.cost_usd, "web_search");
    if (res.results.length === 0) {
      throw new Error(`web_search found nothing for "${query}" (${res.errors.join("; ") || "no search provider configured"})`);
    }
    return {
      status: "ok",
      summary: `Found ${res.results.length} live result(s) for "${query}" via ${res.provider}`,
      data: { provider: res.provider, results: res.results, errors: res.errors },
    };
  },

  async crawl_website(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const url = typeof params.url === "string" ? params.url.trim() : "";
    if (!url || !isPublicHttpsUrl(url)) throw new Error("crawl_website requires a valid public https:// url");
    const maxPages = typeof params.max_pages === "number" ? params.max_pages : 6;
    const maxDepth = typeof params.max_depth === "number" ? params.max_depth : 2;

    const crawl = await crawlWebsite({ url, maxPages, maxDepth });
    const header = `Crawl of ${crawl.final_origin} · robots: ${crawl.robots} · sitemap URLs: ${crawl.sitemap_urls_found} · tech: ${crawl.tech.join(", ") || "none detected"}`;
    const body = [header, ...crawl.pages.map(pageDigest)].join("\n\n").slice(0, 30_000);
    let documentId: string | null = null;
    if (crawl.pages_crawled > 0) documentId = (await saveDocument(businessId, { title: `Crawl: ${new URL(crawl.final_origin).hostname}`, kind: "sop", body })).id;

    return {
      status: "ok",
      summary: `Crawled ${crawl.pages_crawled} page(s) from ${url} (${crawl.pages_blocked} blocked/disallowed; tech: ${crawl.tech.slice(0, 4).join(", ") || "none"})`,
      data: { ...(crawl as unknown as Record<string, unknown>), document_id: documentId },
    };
  },

  async deep_research(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    const topic = typeof params.topic === "string" ? params.topic.trim() : "";
    if (!topic) throw new Error("deep_research requires a topic");
    const urls = Array.isArray(params.competitor_urls)
      ? params.competitor_urls.filter((u): u is string => typeof u === "string" && isPublicHttpsUrl(u)).slice(0, 3)
      : [];

    const queries = [topic, `${topic} competitors market analysis`, `${topic} customer pain points reviews`];
    const searchBatches = await Promise.all(queries.map((q) => webSearch({ query: q, maxResults: 6, allowLlmSearch: true })));
    await logLlmCost(businessId, taskId, searchBatches.reduce((n, b) => n + b.cost_usd, 0), "deep_research_search");
    const allResults = searchBatches.flatMap((b) => b.results);

    const crawlTargets = [...new Set([...urls, ...allResults.map((r) => r.url).filter(isPublicHttpsUrl)])].slice(0, 5);
    const crawls = (await Promise.all(crawlTargets.map((u) => crawlWebsite({ url: u, maxPages: 3, maxDepth: 1 }).catch(() => null)))).filter(
      (c): c is NonNullable<typeof c> => Boolean(c),
    );

    const rawEvidence = [
      `Topic: ${topic}`,
      `Search hits (${allResults.length}):\n` + allResults.slice(0, 15).map((r) => `- ${r.title} (${r.url}): ${r.snippet}`).join("\n"),
      `Crawled pages:\n` + crawls.flatMap((c) => c.pages.map((p) => pageDigest({ ...p, text_excerpt: (p.text_excerpt ?? "").slice(0, 1800) }))).join("\n\n"),
    ].join("\n\n");
    if (allResults.length === 0 && crawls.length === 0) {
      throw new Error(`deep_research found no evidence for "${topic}" (${searchBatches.flatMap((b) => b.errors).join("; ") || "no search provider configured"})`);
    }

    const { text: synthesized, error: synthError } = await synthesize(
      businessId,
      taskId,
      "deep_research",
      "You are the Intelligence Bot (Market & Product Analyst). Produce a structured, executive-ready market analysis in Markdown based ONLY on the provided search and crawl evidence, citing source URLs inline. Sections: Executive Summary, Market Landscape, Competitor Positioning & Messaging, Customer Pain Points, SEO & Content Patterns, Market Gaps & Opportunities, Recommended Actions. Never invent numbers or facts not in the evidence.",
      // About 12k characters: a full 24k prompt timed out on slower models with no write-up at all.
      rawEvidence.slice(0, 12_000),
    );
    const markdown = synthesized ? `# Deep Research: ${topic}\n\n${synthesized}\n\n---\n\n## Evidence\n\n${rawEvidence}` : `# Deep Research: ${topic}\n\n${rawEvidence}`;

    const doc = await saveDocument(businessId, { title: `Deep Research: ${topic.slice(0, 100)}`, kind: "playbook", body: markdown.slice(0, 40_000) });
    const files = [saveDeliverableFile({
      format: params.format,
      slug: topic,
      title: `Deep Research: ${topic}`,
      markdown,
      jsonData: { topic, crawled_urls: crawlTargets, crawls, search_results: allResults.slice(0, 15) },
    })];

    return {
      status: "ok",
      summary: `Completed deep research on "${topic}" (${allResults.length} search results, ${crawls.length} sites crawled${synthesized ? "" : `, raw evidence only: write-up failed because ${synthError ?? "no model is reachable"}`}, saved as ${files[0].filename})`,
      data: { topic, document_id: doc.id, search_count: allResults.length, crawled_urls: crawlTargets, files },
    };
  },
};

import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { hasContentChanged } from "@/lib/intelligence/competitors";
import { odiScore, type MarketGapInput } from "@/lib/intelligence/odi";
import { isPublicHttpsUrl } from "@/lib/marketing/seo";
import { webSearch } from "@/lib/intelligence/web-search";
import { crawlWebsite } from "@/lib/intelligence/crawler";
import { saveDeliverableFiles } from "@/lib/intelligence/deliverables";
import { generateTextForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";

type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };

function requireCtx(ctx?: ToolCtx): ToolCtx {
  if (!ctx) throw new Error("intelligence tools require businessId and taskId");
  return ctx;
}

function chunkText(text: string, size = 1200): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += size) {
    chunks.push(clean.slice(i, i + size));
  }
  return chunks;
}

export const intelligenceTools = {
  async ingest_product_surface(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const url = typeof params.url === "string" ? params.url.trim() : "";
    let body = typeof params.summary === "string" ? params.summary.trim() : "";
    const title = typeof params.title === "string" && params.title.trim() ? params.title.trim() : url || "Product surface";

    if (url && isPublicHttpsUrl(url) && !body) {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (res.ok) body = (await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 8000);
    }
    if (!body) throw new Error("ingest_product_surface requires a summary or reachable public https url");

    const supabase = getSupabase();
    const { data: doc, error } = await supabase
      .from("documents")
      .insert({ business_id: businessId, title, kind: "sop", body })
      .select("id")
      .single();
    if (error) throw new Error(`could not save product document: ${error.message}`);

    const chunks = chunkText(body);
    if (chunks.length) {
      await supabase.from("document_chunks").insert(
        chunks.map((content, chunk_index) => ({
          document_id: doc.id,
          business_id: businessId,
          chunk_index,
          content,
        })),
      );
    }
    return { status: "ok", summary: `Ingested "${title}" (${chunks.length} chunks)`, data: { document_id: doc.id, chunks: chunks.length } };
  },

  async monitor_competitors(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const name = String(params.name ?? "").trim();
    const domain = String(params.domain ?? "").trim().toLowerCase();
    const url = typeof params.url === "string" ? params.url.trim() : `https://${domain}`;
    let summary = typeof params.summary === "string" ? params.summary.trim() : "";
    if (!name || !domain) throw new Error("monitor_competitors requires name and domain");

    if (!summary && isPublicHttpsUrl(url)) {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (res.ok) summary = (await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 4000);
    }
    if (!summary) summary = `Checked ${name} (${domain}) — no text payload provided`;

    const supabase = getSupabase();
    const { data: comp, error } = await supabase
      .from("competitors")
      .upsert({ business_id: businessId, name, domain }, { onConflict: "business_id,domain" })
      .select("id")
      .single();
    if (error) throw new Error(`could not upsert competitor: ${error.message}`);

    const { data: prev } = await supabase
      .from("competitor_snapshots")
      .select("content_hash")
      .eq("competitor_id", comp.id)
      .eq("url", url)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const diff = hasContentChanged(prev?.content_hash, summary);
    if (!diff.changed) {
      return { status: "ok", summary: `No change detected for ${name} (${url})`, data: { competitor_id: comp.id, changed: false } };
    }

    await supabase.from("competitor_snapshots").insert({
      competitor_id: comp.id,
      business_id: businessId,
      url,
      content_hash: diff.hash,
      summary: summary.slice(0, 1500),
    });
    return { status: "ok", summary: `Captured updated snapshot for ${name}`, data: { competitor_id: comp.id, changed: true, hash: diff.hash } };
  },

  async mine_market_reviews(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId, taskId } = requireCtx(ctx);
    const competitor = String(params.competitor_name ?? "").trim();
    const themes = Array.isArray(params.themes) ? params.themes.map(String) : [String(params.themes ?? "")].filter(Boolean);
    if (!competitor || themes.length === 0) throw new Error("mine_market_reviews requires competitor_name and themes");

    await getSupabase().from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent: "marketing",
      type: "market_reviews_mined",
      payload: { competitor_name: competitor, themes },
    });
    return { status: "ok", summary: `Recorded ${themes.length} buyer review themes for ${competitor}`, data: { competitor, themes } };
  },

  async synthesize_market_gaps(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const raw = Array.isArray(params.gaps) ? (params.gaps as MarketGapInput[]) : [];
    if (raw.length === 0) throw new Error("synthesize_market_gaps requires at least one gap");

    const rows = raw.map((g) => ({
      business_id: businessId,
      job_statement: String(g.job_statement).trim(),
      segment: String(g.segment).trim(),
      importance: Number(g.importance),
      satisfaction: Number(g.satisfaction),
      opportunity_score: odiScore(Number(g.importance), Number(g.satisfaction)),
      search_keyword: g.search_keyword ? String(g.search_keyword).trim() : null,
    }));

    const { data, error } = await getSupabase().from("market_gaps").insert(rows).select("id, opportunity_score");
    if (error) throw new Error(`could not save market gaps: ${error.message}`);
    return { status: "ok", summary: `Saved ${rows.length} ODI-scored market gaps`, data: { gaps: data ?? [] } };
  },

  async propose_messaging_house(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const title = String(params.title ?? "Messaging house").trim();
    const body = String(params.body ?? "").trim();
    if (!body) throw new Error("propose_messaging_house requires body");

    const supabase = getSupabase();
    const { data: latest } = await supabase
      .from("documents")
      .select("version")
      .eq("business_id", businessId)
      .eq("kind", "messaging")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    const version = (latest?.version ?? 0) + 1;
    const { data: doc, error } = await supabase
      .from("documents")
      .insert({ business_id: businessId, title, kind: "messaging", body, version })
      .select("id")
      .single();
    if (error) throw new Error(`could not save messaging house v${version}: ${error.message}`);

    const claims = Array.isArray(params.claims) ? (params.claims as Array<{ claim_text: string; metric_value?: string; source_ref: string }>) : [];
    if (claims.length) {
      await supabase.from("claims_library").insert(
        claims.map((c) => ({
          business_id: businessId,
          claim_text: String(c.claim_text),
          metric_value: c.metric_value ? String(c.metric_value) : null,
          source_ref: String(c.source_ref),
          status: "active",
        })),
      );
    }
    return { status: "ok", summary: `Proposed Messaging House v${version} (${claims.length} claims)`, data: { document_id: doc.id, version } };
  },

  async define_kpi_tree(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const nodes = Array.isArray(params.nodes)
      ? (params.nodes as Array<{ name: string; metric: string; driver_type: string; target_value?: number }>)
      : [];
    if (nodes.length === 0) throw new Error("define_kpi_tree requires nodes");

    const { data, error } = await getSupabase()
      .from("kpi_tree_nodes")
      .insert(
        nodes.map((n) => ({
          business_id: businessId,
          name: String(n.name),
          metric: String(n.metric),
          driver_type: String(n.driver_type),
          target_value: n.target_value !== undefined ? Number(n.target_value) : null,
        })),
      )
      .select("id");
    if (error) throw new Error(`could not save KPI tree nodes: ${error.message}`);
    return { status: "ok", summary: `Defined ${nodes.length} KPI tree nodes`, data: { node_ids: (data ?? []).map((r) => r.id) } };
  },

  async web_search(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    requireCtx(ctx);
    const query = typeof params.query === "string" ? params.query.trim() : "";
    if (!query) throw new Error("web_search requires a query");
    const maxResults = typeof params.max_results === "number" ? params.max_results : 8;
    const res = await webSearch({ query, maxResults });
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
    const body = crawl.pages
      .map((p) =>
        p.status === "ok"
          ? `## ${p.title || p.url} (${p.url})\nHeadings: ${(p.headings ?? []).join(" | ")}\n${p.text_excerpt ?? ""}`
          : `## ${p.url}\nStatus: ${p.status} (${p.error ?? ""})`,
      )
      .join("\n\n")
      .slice(0, 24000);

    if (body) {
      await getSupabase().from("documents").insert({
        business_id: businessId,
        title: `Crawl: ${new URL(url).hostname}`,
        kind: "sop",
        body,
      });
    }

    return {
      status: "ok",
      summary: `Crawled ${crawl.pages_crawled} page(s) from ${url} (${crawl.pages_blocked} blocked/disallowed)`,
      data: crawl as unknown as Record<string, unknown>,
    };
  },

  async deep_research(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
    const { businessId } = requireCtx(ctx);
    const topic = typeof params.topic === "string" ? params.topic.trim() : "";
    if (!topic) throw new Error("deep_research requires a topic");
    const urls = Array.isArray(params.competitor_urls)
      ? params.competitor_urls.filter((u): u is string => typeof u === "string" && isPublicHttpsUrl(u)).slice(0, 3)
      : [];

    const queries = [topic, `${topic} competitors market analysis`, `${topic} customer pain points reviews`];
    const searchBatches = await Promise.all(queries.map((q) => webSearch({ query: q, maxResults: 5 })));
    const allResults = searchBatches.flatMap((b) => b.results);

    const crawlTargets = [...new Set([...urls, ...allResults.map((r) => r.url).filter(isPublicHttpsUrl)])].slice(0, 4);
    const crawls = await Promise.all(
      crawlTargets.map((u) => crawlWebsite({ url: u, maxPages: 4, maxDepth: 1 }).catch(() => null)),
    );

    const rawEvidence = [
      `Topic: ${topic}`,
      `Search Hits (${allResults.length}):\n` +
        allResults.slice(0, 12).map((r) => `- ${r.title} (${r.url}): ${r.snippet}`).join("\n"),
      `Crawled Pages:\n` +
        crawls
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .flatMap((c) =>
            c.pages.map((p) =>
              p.status === "ok"
                ? `### ${p.title || p.url} (${p.url})\nMeta: ${p.meta_description ?? ""}\nHeadings: ${(p.headings ?? []).join(" | ")}\nJSON-LD: ${JSON.stringify(p.json_ld ?? []).slice(0, 500)}\nExcerpt: ${(p.text_excerpt ?? "").slice(0, 1800)}`
                : `### ${p.url}\nStatus: ${p.status} (${p.error ?? ""})`,
            ),
          )
          .join("\n\n"),
    ].join("\n\n");

    let synthesizedMarkdown = `# Deep Research: ${topic}\n\n${rawEvidence}`;
    try {
      const modelCfg = await resolveAgentModelConfig(businessId, "marketing:intel");
      if (modelCfg.apiKey) {
        synthesizedMarkdown = await generateTextForAgent(
          modelCfg,
          "You are Intelligence Bot (Market & Product Analyst). Produce a detailed, structured, executive-ready competitor & market analysis in Markdown based ONLY on the provided crawled pages and search evidence. Include: Executive Summary, Positioning & Messaging Comparison, Core Services/Capabilities, SEO & Content Structure, Market Gaps & Opportunities, and Actionable Recommendations.",
          rawEvidence.slice(0, 18000),
        );
      }
    } catch {
      // Fall back to raw structured evidence markdown if LLM synthesis fails
    }

    const body = synthesizedMarkdown.slice(0, 30000);
    await getSupabase().from("documents").insert({
      business_id: businessId,
      title: `Deep Research: ${topic.slice(0, 100)}`,
      kind: "playbook",
      body,
    });

    const files = saveDeliverableFiles({
      slug: topic,
      title: `Deep Research: ${topic}`,
      markdown: synthesizedMarkdown,
      jsonData: {
        topic,
        crawled_urls: crawlTargets,
        crawls: crawls.filter(Boolean),
        search_results: allResults.slice(0, 12),
      },
    });

    return {
      status: "ok",
      summary: `Completed deep research on "${topic}" (${allResults.length} search results, ${crawlTargets.length} sites crawled, ${files.length} deliverable files saved)`,
      data: {
        topic,
        search_count: allResults.length,
        crawled_urls: crawlTargets,
        files,
      },
    };
  },
};

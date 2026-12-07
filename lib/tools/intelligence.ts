import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { hasContentChanged } from "@/lib/intelligence/competitors";
import { odiScore, type MarketGapInput } from "@/lib/intelligence/odi";
import { isPublicHttpsUrl } from "@/lib/marketing/seo";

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
};

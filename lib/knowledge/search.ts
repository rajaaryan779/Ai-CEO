import { getSupabase } from "@/lib/supabase/server";

export type KnowledgeHit = { id: string; title: string; kind: string; snippet: string; rank: number };

// Top matching passages from the company's documents (lib: search_documents in
// the knowledge migration). Matched words come back wrapped in « ».
export async function searchKnowledge(businessId: string, query: string, limit = 3): Promise<KnowledgeHit[]> {
  const { data } = await getSupabase().rpc("search_documents", {
    p_business_id: businessId,
    p_query: query,
    p_limit: limit,
  });
  return (data ?? []) as KnowledgeHit[];
}

export async function searchHybridKnowledge(
  businessId: string,
  query: string,
  limit = 5,
  embedding: number[] | null = null,
): Promise<KnowledgeHit[]> {
  const { data, error } = await getSupabase().rpc("search_documents_hybrid", {
    p_business_id: businessId,
    p_query: query,
    p_embedding: embedding,
    p_limit: limit,
  });
  if (error || !data?.length) return searchKnowledge(businessId, query, limit);
  return (data as Array<{ document_id: string; title: string; kind: string; content: string; score: number }>).map((r) => ({
    id: r.document_id,
    title: r.title,
    kind: r.kind,
    snippet: r.content,
    rank: r.score,
  }));
}

export async function intelligenceBrief(businessId: string): Promise<string> {
  const supabase = getSupabase();
  const [{ data: gaps }, { data: claims }] = await Promise.all([
    supabase
      .from("market_gaps")
      .select("job_statement, segment, opportunity_score, search_keyword")
      .eq("business_id", businessId)
      .eq("status", "open")
      .order("opportunity_score", { ascending: false })
      .limit(3),
    supabase
      .from("claims_library")
      .select("claim_text, metric_value, source_ref")
      .eq("business_id", businessId)
      .eq("status", "active")
      .limit(5),
  ]);
  const lines: string[] = [];
  if (gaps?.length) {
    lines.push(
      "Top ODI market gaps:\n" +
        gaps.map((g) => `- [${g.segment}] ${g.job_statement} (ODI ${g.opportunity_score}${g.search_keyword ? `, kw: "${g.search_keyword}"` : ""})`).join("\n"),
    );
  }
  if (claims?.length) {
    lines.push("Approved claims library:\n" + claims.map((c) => `- ${c.claim_text} (source: ${c.source_ref})`).join("\n"));
  }
  return lines.join("\n");
}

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

// The latest messaging house and up to 2 brand guides, whatever the task says:
// search alone can rank them below a policy that shares more words with the task.
export async function voiceDocs(businessId: string): Promise<KnowledgeHit[]> {
  const { data } = await getSupabase()
    .from("documents")
    .select("id, title, kind, body")
    .eq("business_id", businessId)
    .in("kind", ["messaging", "brand"])
    .order("updated_at", { ascending: false })
    .limit(10);
  const rows = data ?? [];
  const picked = [...rows.filter((d) => d.kind === "messaging").slice(0, 1), ...rows.filter((d) => d.kind === "brand").slice(0, 2)];
  return picked.map((d) => {
    const max = d.kind === "messaging" ? 1500 : 800;
    return { id: d.id, title: d.title, kind: d.kind, snippet: d.body.length > max ? `${d.body.slice(0, max - 1)}…` : d.body, rank: 1 };
  });
}

export function knowledgeText(hits: KnowledgeHit[]) {
  if (!hits.length) return "No matching company documents.";
  return hits.map((h) => `- "${h.title}" (${h.kind}): ${h.snippet.replace(/[«»]/g, "")}`).join("\n");
}

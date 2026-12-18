// Query-time retrieval: hybrid chunk search (RRF of full-text + local vectors,
// in SQL) plus one hop of the knowledge graph, limited to the scopes the
// asking agent may read. Results are cached briefly per corpus version.
import { getSupabase } from "@/lib/supabase/server";
import { searchKnowledge } from "@/lib/knowledge/search";
import { embedQuery, toPgVector } from "@/lib/knowledge/embed";
import { corpusEpoch } from "@/lib/knowledge/ingest";
import {
  Lru,
  buildContext,
  departmentOfAgent,
  queryNgrams,
  resolveScopeKeys,
  rrfFuse,
  type KnowledgeScopeSetting,
} from "@/lib/knowledge/core";

export type RetrievedChunk = { id: string; document_id: string; title: string; scope_key: string; content: string; score: number; via: "hybrid" | "graph" | "fts" };
export type RetrievedEntity = { id: string; name: string; entity_type: string; description: string; scope_key: string };
export type RetrievedRelation = {
  source_entity_id: string;
  target_entity_id: string;
  source_name: string;
  target_name: string;
  relation: string;
  description: string;
  weight: number;
};
export type RetrievalResult = {
  scopes: string[];
  chunks: RetrievedChunk[];
  entities: RetrievedEntity[];
  relations: RetrievedRelation[];
  contextText: string;
  cached: boolean;
};

const cache = new Lru<Omit<RetrievalResult, "cached">>(200, 10 * 60_000);
let warnedLegacy = false;
function warnLegacy(reason: string) {
  if (warnedLegacy) return;
  warnedLegacy = true;
  console.warn(`[knowledge] falling back to full-text search_documents (${reason}); apply supabase/migrations/20261214000000_knowledge_graph_rag.sql`);
}

export async function resolveScopes({
  businessId,
  agentKey,
  department,
}: {
  businessId: string;
  agentKey?: string | null;
  department?: string | null;
}): Promise<string[]> {
  const supabase = getSupabase();
  if (agentKey === "ceo") {
    const { data } = await supabase.from("documents").select("department").eq("business_id", businessId).not("department", "is", null).limit(1000);
    return resolveScopeKeys({ agentKey, allDepartments: (data ?? []).map((d) => d.department as string) });
  }
  const dept = department ?? departmentOfAgent(agentKey);
  let setting: KnowledgeScopeSetting | null = null;
  if (dept === "marketing") {
    const { data } = await supabase.from("marketing_department_settings").select("knowledge_scope").eq("business_id", businessId).maybeSingle();
    setting = (data?.knowledge_scope as KnowledgeScopeSetting | undefined) ?? null;
  }
  return resolveScopeKeys({ agentKey, department: dept, setting });
}

// Changes whenever a document in these scopes is added, edited, re-indexed or
// removed (row count + latest updated_at), or anything is written in-process.
export async function corpusVersion(businessId: string, scopes: string[]): Promise<string | null> {
  const { data, count, error } = await getSupabase()
    .from("documents")
    .select("updated_at, indexed_at", { count: "exact" })
    .eq("business_id", businessId)
    .in("scope_key", scopes)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) return null;
  return `${count ?? 0}:${data?.[0]?.updated_at ?? ""}:${corpusEpoch()}`;
}

async function legacyRetrieve(businessId: string, query: string, limit: number, scopes: string[]): Promise<Omit<RetrievalResult, "cached">> {
  const hits = await searchKnowledge(businessId, query, Math.min(limit, 10));
  const chunks: RetrievedChunk[] = hits.map((h) => ({
    id: h.id,
    document_id: h.id,
    title: h.title,
    scope_key: "company",
    content: h.snippet.replace(/[«»]/g, ""),
    score: h.rank,
    via: "fts",
  }));
  return { scopes, chunks, entities: [], relations: [], contextText: buildContext(chunks) };
}

async function graphStep(businessId: string, scopes: string[], query: string, embedding: string | null) {
  const supabase = getSupabase();
  const [vec, named] = await Promise.all([
    embedding
      ? supabase.rpc("match_kg_entities", { p_business_id: businessId, p_scopes: scopes, p_embedding: embedding, p_limit: 8 })
      : Promise.resolve({ data: [] as unknown[], error: null }),
    supabase
      .from("kg_entities")
      .select("id, name, entity_type, description, scope_key")
      .eq("business_id", businessId)
      .in("scope_key", scopes)
      .in("name_norm", queryNgrams(query))
      .limit(8),
  ]);
  const seeds = new Map<string, RetrievedEntity>();
  for (const e of [...((named.data ?? []) as RetrievedEntity[]), ...((vec.data ?? []) as Array<RetrievedEntity & { similarity: number }>).filter((e) => e.similarity >= 0.55)]) {
    if (!seeds.has(e.id)) seeds.set(e.id, { id: e.id, name: e.name, entity_type: e.entity_type, description: e.description, scope_key: e.scope_key });
  }
  const entities = [...seeds.values()].slice(0, 10);
  if (!entities.length) return { entities, relations: [] as RetrievedRelation[], chunkIds: [] as string[] };
  const ids = entities.map((e) => e.id);
  const list = ids.join(",");

  const [{ data: relRows }, { data: mentionRows }] = await Promise.all([
    supabase
      .from("kg_relations")
      .select("source_entity_id, target_entity_id, relation, description, weight")
      .eq("business_id", businessId)
      .in("scope_key", scopes)
      .or(`source_entity_id.in.(${list}),target_entity_id.in.(${list})`)
      .order("weight", { ascending: false })
      .limit(20),
    supabase.from("kg_mentions").select("entity_id, chunk_id").in("entity_id", ids).limit(200),
  ]);

  const names = new Map(entities.map((e) => [e.id, e.name]));
  const missing = [...new Set((relRows ?? []).flatMap((r) => [r.source_entity_id as string, r.target_entity_id as string]))].filter((id) => !names.has(id));
  if (missing.length) {
    const { data } = await supabase.from("kg_entities").select("id, name").in("id", missing);
    for (const e of data ?? []) names.set(e.id as string, e.name as string);
  }
  const relations: RetrievedRelation[] = (relRows ?? []).map((r) => ({
    source_entity_id: r.source_entity_id as string,
    target_entity_id: r.target_entity_id as string,
    source_name: names.get(r.source_entity_id as string) ?? "?",
    target_name: names.get(r.target_entity_id as string) ?? "?",
    relation: r.relation as string,
    description: (r.description as string) ?? "",
    weight: Number(r.weight) || 0,
  }));

  // Chunks mentioning the most seed entities first.
  const freq = new Map<string, number>();
  for (const m of mentionRows ?? []) freq.set(m.chunk_id as string, (freq.get(m.chunk_id as string) ?? 0) + 1);
  const chunkIds = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return { entities, relations, chunkIds };
}

export async function retrieveKnowledge({
  businessId,
  query,
  agentKey,
  department,
  limit = 8,
}: {
  businessId: string;
  query: string;
  agentKey?: string | null;
  department?: string | null;
  limit?: number;
}): Promise<RetrievalResult> {
  const supabase = getSupabase();
  const scopes = await resolveScopes({ businessId, agentKey, department });
  const q = query.trim().slice(0, 2000);
  if (!q) return { scopes, chunks: [], entities: [], relations: [], contextText: "", cached: false };

  const version = await corpusVersion(businessId, scopes);
  if (version === null) {
    warnLegacy("documents.scope_key missing");
    return { ...(await legacyRetrieve(businessId, q, limit, scopes)), cached: false };
  }
  const key = `${businessId}|${scopes.join(",")}|${limit}|${q.toLowerCase().replace(/\s+/g, " ")}|${version}`;
  const hit = cache.get(key);
  if (hit) return { ...hit, cached: true };

  const embedding = await embedQuery(q)
    .then(toPgVector)
    .catch((err) => {
      console.warn("[knowledge] query embedding failed, using full-text only:", (err as Error).message);
      return null;
    });

  const { data: rows, error } = await supabase.rpc("search_knowledge_chunks", {
    p_business_id: businessId,
    p_scopes: scopes,
    p_query: q,
    p_embedding: embedding,
    p_limit: limit,
  });
  if (error) {
    warnLegacy(error.message);
    return { ...(await legacyRetrieve(businessId, q, limit, scopes)), cached: false };
  }
  const hybrid: RetrievedChunk[] = ((rows ?? []) as Array<Omit<RetrievedChunk, "via">>).map((r) => ({ ...r, via: "hybrid" }));

  const graph = await graphStep(businessId, scopes, q, embedding).catch((err) => {
    console.warn("[knowledge] graph step failed:", (err as Error).message);
    return { entities: [] as RetrievedEntity[], relations: [] as RetrievedRelation[], chunkIds: [] as string[] };
  });
  let graphChunks: RetrievedChunk[] = [];
  const extraIds = graph.chunkIds.filter((id) => !hybrid.some((h) => h.id === id)).slice(0, 4);
  if (extraIds.length) {
    const { data } = await supabase
      .from("document_chunks")
      .select("id, document_id, scope_key, content, documents(title)")
      .in("id", extraIds);
    const byId = new Map((data ?? []).map((c) => [c.id as string, c]));
    graphChunks = extraIds.flatMap((id) => {
      const c = byId.get(id);
      if (!c) return [];
      const doc = c.documents as unknown as { title: string } | null;
      return [{ id, document_id: c.document_id as string, title: doc?.title ?? "Document", scope_key: c.scope_key as string, content: c.content as string, score: 0, via: "graph" as const }];
    });
  }

  const chunks = rrfFuse([hybrid, graphChunks])
    .slice(0, limit)
    .map(({ rrf, ...c }) => ({ ...c, score: c.via === "graph" ? Number(rrf.toFixed(4)) : c.score }));
  const result = { scopes, chunks, entities: graph.entities, relations: graph.relations, contextText: buildContext(chunks, graph.relations.map((r) => ({ ...r, source: r.source_name, target: r.target_name }))) };
  cache.set(key, result);
  return { ...result, cached: false };
}

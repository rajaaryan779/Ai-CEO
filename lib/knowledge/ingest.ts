// Every knowledge write goes through here: documents row -> chunks -> local
// embeddings (synchronous, status pending -> indexing -> indexed | failed), then
// knowledge-graph extraction scheduled after the response.
import { getSupabase } from "@/lib/supabase/server";
import { chunkText } from "@/lib/knowledge/chunk";
import { embedTexts, toPgVector } from "@/lib/knowledge/embed";
import { extractGraph } from "@/lib/knowledge/graph";
import { scopeKeyOf } from "@/lib/knowledge/core";
import type { SourceType } from "@/lib/knowledge/extract";

// Routes pass `after` from next/server; tools default to fire-and-forget.
export type Scheduler = (task: () => Promise<void>) => void;
const background: Scheduler = (task) => {
  void task().catch((err) => console.error("[knowledge] background task failed:", err));
};

export type IngestInput = {
  businessId: string;
  title: string;
  body: string;
  kind?: string;
  version?: number;
  scope: { department?: string | null; agentKey?: string | null };
  source: { type: SourceType; fileName?: string; mimeType?: string; sizeBytes?: number };
};

export type IngestResult = {
  id: string;
  title: string;
  created_at: string;
  index_status: "pending" | "indexed" | "failed";
  chunks: number;
  error?: string;
};

// Bumped on every write in this process so retrieval / pack caches see deletes
// and finished graph builds immediately.
const g = globalThis as unknown as { __knowledgeEpoch?: number };
export const corpusEpoch = () => g.__knowledgeEpoch ?? 0;
const bumpEpoch = () => {
  g.__knowledgeEpoch = corpusEpoch() + 1;
};

const MISSING_SCHEMA = /column|schema cache|does not exist/i;

async function writeChunks(doc: { id: string; business_id: string; department: string | null; agent_key: string | null; body: string }) {
  const supabase = getSupabase();
  const pieces = chunkText(doc.body);
  const vectors = await embedTexts(pieces);
  for (let i = 0; i < pieces.length; i += 100) {
    const { error } = await supabase.from("document_chunks").insert(
      pieces.slice(i, i + 100).map((content, j) => ({
        document_id: doc.id,
        business_id: doc.business_id,
        department: doc.department,
        agent_key: doc.agent_key,
        chunk_index: i + j,
        content,
        embedding: toPgVector(vectors[i + j]),
      })),
    );
    if (error) throw new Error(`chunk insert failed: ${error.message}`);
  }
  return pieces.length;
}

// Chunks + embeddings for a document row; records the outcome on the row.
async function indexRow(doc: { id: string; business_id: string; department: string | null; agent_key: string | null; body: string }) {
  const supabase = getSupabase();
  await supabase.from("documents").update({ index_status: "indexing", index_error: null }).eq("id", doc.id);
  try {
    const chunks = await writeChunks(doc);
    const { error } = await supabase
      .from("documents")
      .update({ index_status: "indexed", index_error: null, indexed_at: new Date().toISOString() })
      .eq("id", doc.id);
    if (error) throw new Error(error.message);
    return { index_status: "indexed" as const, chunks };
  } catch (err) {
    const message = (err as Error).message;
    await supabase.from("documents").update({ index_status: "failed", index_error: message }).eq("id", doc.id);
    return { index_status: "failed" as const, chunks: 0, error: message };
  } finally {
    bumpEpoch();
  }
}

// Graph extraction for one document. Never throws: a missing model or a bad
// reply is recorded in index_error and the vectors keep working.
// Builds run one at a time per server process: a bulk upload or reindex would
// otherwise fire every model call at once and time them all out.
const q = globalThis as unknown as { __knowledgeGraphQueue?: Promise<void> };
export function buildGraphForDocument(documentId: string): Promise<void> {
  const run = (q.__knowledgeGraphQueue ?? Promise.resolve()).then(() => buildGraphNow(documentId));
  q.__knowledgeGraphQueue = run;
  return run;
}

async function buildGraphNow(documentId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: doc } = await supabase
    .from("documents")
    .select("id, business_id, title, scope_key")
    .eq("id", documentId)
    .maybeSingle();
  if (!doc) return;
  const { data: chunks } = await supabase
    .from("document_chunks")
    .select("id, content")
    .eq("document_id", documentId)
    .order("chunk_index", { ascending: true });
  try {
    const graph = await extractGraph({ businessId: doc.business_id, documentId, title: doc.title, scopeKey: doc.scope_key, chunks: chunks ?? [] });
    // A stale build (document reindexed meanwhile) leaves the status to the fresh build queued behind it.
    if (graph.stale) return;
    const partial = graph.failedGroups ? `knowledge graph partial: ${graph.failedGroups} section(s) could not be read by the model; reindex to retry` : null;
    await supabase.from("documents").update({ indexed_at: new Date().toISOString(), index_error: partial }).eq("id", documentId);
  } catch (err) {
    const message = `knowledge graph skipped: ${(err as Error).message}`.slice(0, 1000);
    console.warn(`[knowledge] ${doc.title}: ${message}`);
    await supabase.from("documents").update({ index_error: message }).eq("id", documentId);
  } finally {
    bumpEpoch();
  }
}

export async function ingestDocument(input: IngestInput, schedule: Scheduler = background): Promise<IngestResult> {
  const supabase = getSupabase();
  const agentKey = input.scope.agentKey ?? null;
  const department = input.scope.department ?? (agentKey && agentKey !== "ceo" ? agentKey.split(":")[0] : null);
  const base = {
    business_id: input.businessId,
    title: input.title.slice(0, 200),
    kind: input.kind ?? "other",
    body: input.body,
    department,
    ...(input.version ? { version: input.version } : {}),
  };
  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      ...base,
      agent_key: agentKey,
      source_type: input.source.type,
      file_name: input.source.fileName ?? null,
      mime_type: input.source.mimeType ?? null,
      size_bytes: input.source.sizeBytes ?? null,
      index_status: "indexing",
    })
    .select("id, title, created_at")
    .single();

  if (error && MISSING_SCHEMA.test(error.message)) {
    // Knowledge migration (20261214000000) not applied yet: save the document
    // the old way so writers keep working; it can be backfilled later.
    console.warn(`[knowledge] migration 20261214000000_knowledge_graph_rag.sql not applied (${error.message}); saved without vectors`);
    const { data: legacy, error: legacyErr } = await supabase.from("documents").insert(base).select("id, title, created_at").single();
    if (legacyErr || !legacy) throw new Error(`could not save document "${input.title}": ${legacyErr?.message ?? "unknown error"}`);
    bumpEpoch();
    return { ...legacy, index_status: "pending", chunks: 0, error: "knowledge migration not applied; document saved without vectors" };
  }
  if (error || !doc) throw new Error(`could not save document "${input.title}": ${error?.message ?? "unknown error"}`);

  const res = await indexRow({ id: doc.id, business_id: input.businessId, department, agent_key: agentKey, body: input.body });
  if (res.index_status === "indexed" && res.chunks > 0) schedule(() => buildGraphForDocument(doc.id));
  return { ...doc, ...res };
}

// Drops a document's chunks (and with them its mentions) and graph relations,
// then indexes it again and schedules a fresh graph build.
export async function reindexDocument(id: string, schedule: Scheduler = background): Promise<IngestResult> {
  const supabase = getSupabase();
  const { data: doc, error } = await supabase
    .from("documents")
    .select("id, business_id, title, body, department, agent_key, scope_key, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`could not load document: ${error.message}`);
  if (!doc) throw new Error("document not found");

  const del = await supabase.from("document_chunks").delete().eq("document_id", id);
  if (del.error) throw new Error(`could not clear old chunks: ${del.error.message}`);
  await supabase.from("kg_relations").delete().eq("document_id", id);
  await supabase.rpc("kg_refresh", { p_business_id: doc.business_id, p_scope_key: doc.scope_key });

  const res = await indexRow(doc);
  if (res.index_status === "indexed" && res.chunks > 0) schedule(() => buildGraphForDocument(id));
  return { id, title: doc.title, created_at: doc.created_at, ...res };
}

// Deletes a document (chunks, mentions and relations cascade) and prunes graph
// entities nothing mentions any more. Returns the title, or null if not found.
export async function deleteDocument(businessId: string, id: string): Promise<string | null> {
  const supabase = getSupabase();
  // select("*"): scope_key only exists once the migration is applied.
  const { data, error } = await supabase.from("documents").delete().eq("id", id).eq("business_id", businessId).select("*");
  if (error) throw new Error(error.message);
  if (!data?.length) return null;
  bumpEpoch();
  const row = data[0] as { title: string; department: string | null; agent_key?: string | null; scope_key?: string };
  const scopeKey = row.scope_key ?? scopeKeyOf({ department: row.department, agentKey: row.agent_key });
  await supabase.rpc("kg_refresh", { p_business_id: businessId, p_scope_key: scopeKey }); // best-effort prune
  return row.title;
}

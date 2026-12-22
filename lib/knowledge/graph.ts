// LightRAG-style knowledge graph extraction (design and prompt adapted from
// HKUDS/LightRAG, MIT): per document, the owning agent's model pulls entities
// and relations out of ~6k-char groups of chunks; entities are merged per
// business + scope, embedded, and linked to the chunks that mention them.
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { generateJsonForAgent, resolveAgentModelConfig, type ResolvedAgentModel } from "@/lib/agents/llm-adapter";
import { listLocalSecrets } from "@/lib/agents/local-store";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { groupChunks, mergeDescription, normalizeName } from "@/lib/knowledge/core";
import { embedTexts, toPgVector } from "@/lib/knowledge/embed";

export const ENTITY_TYPES = ["organization", "person", "product", "feature", "market", "location", "concept", "event", "metric"] as const;

const ExtractionSchema = z.object({
  entities: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        type: z.enum(ENTITY_TYPES).catch("concept"),
        description: z.string().catch("").default(""),
      }),
    )
    .catch([]),
  relations: z
    .array(
      z.object({
        source: z.string().trim().min(1),
        target: z.string().trim().min(1),
        relation: z.string().trim().min(1).max(80),
        description: z.string().catch("").default(""),
        strength: z.coerce.number().min(1).max(10).catch(5),
      }),
    )
    .catch([]),
});

const SYSTEM = `You are building a knowledge graph from a company's business documents.
Step 1 - entities. Identify every clearly named entity. For each give:
- name: the name as written in the text (proper nouns capitalized)
- type: one of ${ENTITY_TYPES.join(", ")}
- description: a comprehensive description of the entity's attributes and activities, using only the text
Step 2 - relations. Among the entities from step 1, identify pairs that are clearly related. For each give:
- source and target: entity names exactly as in step 1
- relation: a short lowercase verb phrase (e.g. "competes with", "offers", "targets", "priced at")
- description: why the source and target are related, from the text
- strength: 1-10, how strong the relationship is
Use only facts stated in the text; never invent entities or facts. Skip generic words (e.g. "the company", "customers") unless they are named.
Return JSON: {"entities":[{"name","type","description"}],"relations":[{"source","target","relation","description","strength"}]}`;

// Agent scope -> that agent's model; department -> the department head; company -> the CEO.
export function modelKeyForScope(scopeKey: string): string {
  if (scopeKey.startsWith("agent:")) return scopeKey.slice(6);
  if (scopeKey.startsWith("dept:")) return scopeKey.slice(5);
  return "ceo";
}

type Chunk = { id: string; content: string };

export async function extractGraph(params: {
  businessId: string;
  documentId: string;
  title: string;
  scopeKey: string;
  chunks: Chunk[];
}): Promise<{ entities: number; relations: number; failedGroups: number; stale?: true }> {
  const { businessId, documentId, title, scopeKey, chunks } = params;
  if (!chunks.length) return { entities: 0, relations: 0, failedGroups: 0 };
  const supabase = getSupabase();
  // The owning agent's model first; if that call fails (e.g. no API key and the
  // local CLI is signed out), retry once with another agent that has an API key.
  let modelKey = modelKeyForScope(scopeKey);
  let cfg: ResolvedAgentModel = await resolveAgentModelConfig(businessId, modelKey);
  let triedFallback = false;
  const extract = async (prompt: string) => {
    for (;;) {
      // Keys are "dept:bot", a department/"ceo", or a bare marketing bot id from the local key store.
      const [agent, botId] = modelKey.includes(":")
        ? modelKey.split(":")
        : MARKETING_BOTS.some((b) => b.id === modelKey) ? ["marketing", modelKey] : [modelKey, undefined];
      try {
        return await generateJsonForAgent(cfg, ExtractionSchema, SYSTEM, prompt, async (costUsd, usage) => {
          await supabase.from("events").insert({
            business_id: businessId,
            agent,
            type: "llm_call",
            payload: { cost_usd: costUsd, ...usage, purpose: "knowledge_graph", document_id: documentId, model_owner: modelKey, ...(botId ? { bot_id: botId } : {}) },
          });
        });
      } catch (err) {
        const fallback = triedFallback ? undefined : [...listLocalSecrets(businessId).keys()].find((k) => k !== modelKey);
        triedFallback = true;
        if (!fallback) throw err;
        modelKey = fallback;
        cfg = await resolveAgentModelConfig(businessId, fallback);
      }
    }
  };

  type Merged = { name: string; type: string; descriptions: string[]; chunkIds: Set<string> };
  const merged = new Map<string, Merged>();
  const rels: Array<{ s: string; t: string; relation: string; description: string; strength: number }> = [];

  // Smaller groups keep each model call well inside its timeout; one failed group
  // only loses that part of the graph, unless every group fails.
  const groups = groupChunks(chunks, 3500);
  let failed = 0;
  let lastError: unknown;
  for (const group of groups) {
    const text = group.map((c) => c.content).join("\n\n");
    let out: z.infer<typeof ExtractionSchema>;
    try {
      out = await extract(`Document: ${title}\n\nText:\n${text}`);
    } catch (err) {
      failed++;
      lastError = err;
      continue;
    }
    for (const e of out.entities) {
      const key = normalizeName(e.name);
      if (!key) continue;
      const m = merged.get(key) ?? { name: e.name.trim(), type: e.type, descriptions: [], chunkIds: new Set<string>() };
      if (e.description.trim()) m.descriptions.push(e.description.trim());
      // Link the chunks that actually name the entity (all of the group if none do).
      const naming = group.filter((c) => c.content.toLowerCase().includes(key));
      for (const c of naming.length ? naming : group) m.chunkIds.add(c.id);
      merged.set(key, m);
    }
    for (const r of out.relations) {
      rels.push({ s: normalizeName(r.source), t: normalizeName(r.target), relation: r.relation.toLowerCase(), description: r.description.trim(), strength: r.strength });
    }
  }
  if (failed === groups.length) throw lastError;
  if (!merged.size) return { entities: 0, relations: 0, failedGroups: failed };

  const keys = [...merged.keys()];
  const { data: existing, error: exErr } = await supabase
    .from("kg_entities")
    .select("name_norm, description")
    .eq("business_id", businessId)
    .eq("scope_key", scopeKey)
    .in("name_norm", keys);
  if (exErr) throw new Error(`graph lookup failed: ${exErr.message}`);
  const prior = new Map((existing ?? []).map((e) => [e.name_norm as string, (e.description as string) ?? ""]));

  const rows = keys.map((k) => {
    const m = merged.get(k)!;
    const description = m.descriptions.reduce((acc, d) => mergeDescription(acc, d), prior.get(k) ?? "");
    return { business_id: businessId, scope_key: scopeKey, name: m.name, name_norm: k, entity_type: m.type, description, updated_at: new Date().toISOString() };
  });
  // A reindex during this build replaced the chunks and queued a fresh build;
  // writing this stale result would point mentions at deleted chunks.
  const { count: live } = await supabase
    .from("document_chunks")
    .select("id", { count: "exact", head: true })
    .in("id", chunks.map((c) => c.id));
  if (live !== chunks.length) return { entities: 0, relations: 0, failedGroups: 0, stale: true };

  const vectors = await embedTexts(rows.map((r) => `${r.name}: ${r.description}`.slice(0, 1500)));
  const { data: saved, error: upErr } = await supabase
    .from("kg_entities")
    .upsert(rows.map((r, i) => ({ ...r, embedding: toPgVector(vectors[i]) })), { onConflict: "business_id,scope_key,name_norm" })
    .select("id, name_norm");
  if (upErr) throw new Error(`graph entity save failed: ${upErr.message}`);
  const idOf = new Map((saved ?? []).map((e) => [e.name_norm as string, e.id as string]));

  const mentions = keys.flatMap((k) => [...merged.get(k)!.chunkIds].map((chunk_id) => ({ entity_id: idOf.get(k)!, chunk_id }))).filter((m) => m.entity_id);
  if (mentions.length) {
    const { error } = await supabase.from("kg_mentions").upsert(mentions, { onConflict: "entity_id,chunk_id", ignoreDuplicates: true });
    // Chunks deleted after the liveness check above (a reindex mid-build): this
    // build is stale, and the fresh one it queued will write the graph.
    if (error?.code === "23503" && /chunk_id/.test(error.message)) return { entities: 0, relations: 0, failedGroups: 0, stale: true };
    if (error) throw new Error(`graph mention save failed: ${error.message}`);
  }

  // One row per (source, target, relation); the strongest wins.
  const relRows = new Map<string, Record<string, unknown>>();
  for (const r of rels) {
    const source = idOf.get(r.s);
    const target = idOf.get(r.t);
    if (!source || !target || source === target) continue;
    const key = `${source}|${target}|${r.relation}`;
    const prev = relRows.get(key);
    if (prev && (prev.weight as number) >= r.strength) continue;
    relRows.set(key, {
      business_id: businessId,
      scope_key: scopeKey,
      source_entity_id: source,
      target_entity_id: target,
      relation: r.relation,
      description: r.description.slice(0, 600),
      weight: r.strength,
      document_id: documentId,
    });
  }
  if (relRows.size) {
    const { error } = await supabase
      .from("kg_relations")
      .upsert([...relRows.values()], { onConflict: "business_id,scope_key,source_entity_id,target_entity_id,relation" });
    if (error) throw new Error(`graph relation save failed: ${error.message}`);
  }

  await supabase.rpc("kg_refresh", { p_business_id: businessId, p_scope_key: scopeKey });
  return { entities: keys.length, relations: relRows.size, failedGroups: failed };
}

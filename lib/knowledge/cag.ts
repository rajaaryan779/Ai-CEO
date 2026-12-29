// Cache-Augmented Generation: a compact, stable "knowledge pack" (brand,
// messaging, policy and pricing documents + the most-mentioned graph entities)
// that goes into the static, provider-cacheable part of an agent's prompt.
// Per-query retrieval (retrieve.ts) goes into the dynamic part.
import { getSupabase } from "@/lib/supabase/server";
import { Lru } from "@/lib/knowledge/core";
import { corpusVersion, resolveScopes } from "@/lib/knowledge/retrieve";

const PACK_KINDS = ["messaging", "brand", "policy", "pricing"];
// The Messaging House is founder-approved: a draft (approved_at empty) never
// reaches an agent's prompt. Other kinds are unaffected.
const APPROVED_MESSAGING_ONLY = "kind.neq.messaging,approved_at.not.is.null";
const MAX_PACK = 4000;
const DOC_BUDGET = 2600;
const cache = new Lru<string>(100, 60 * 60_000);

type PackDoc = { title: string; kind: string; body: string; scope_key?: string };

export function formatPack(docs: PackDoc[], entities: Array<{ name: string; entity_type: string; description: string }>): string {
  const parts: string[] = [];
  let used = 0;
  for (const d of docs) {
    const head = `### ${d.title} (${d.kind}${d.scope_key ? `, ${d.scope_key}` : ""})\n`;
    const room = Math.min(900, DOC_BUDGET - used - head.length);
    if (room < 150) break;
    const body = d.body.trim().length > room ? `${d.body.trim().slice(0, room - 1)}…` : d.body.trim();
    parts.push(head + body);
    used += head.length + body.length + 2;
  }
  const lines: string[] = [];
  for (const e of entities) {
    const line = `- ${e.name} (${e.entity_type}): ${e.description.replace(/\s+/g, " ").slice(0, 110)}`;
    if (used + line.length + 40 > MAX_PACK) break;
    lines.push(line);
    used += line.length + 1;
  }
  if (lines.length) parts.push(`### Key entities\n${lines.join("\n")}`);
  return parts.length ? `Knowledge pack (stable company reference):\n${parts.join("\n\n")}` : "";
}

export async function knowledgePack({
  businessId,
  agentKey,
  department,
}: {
  businessId: string;
  agentKey?: string | null;
  department?: string | null;
}): Promise<string> {
  const supabase = getSupabase();
  const scopes = await resolveScopes({ businessId, agentKey, department });
  const version = await corpusVersion(businessId, scopes);
  const key = `${businessId}|${scopes.join(",")}|${version}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  let docs: PackDoc[] = [];
  let entities: Array<{ name: string; entity_type: string; description: string }> = [];
  if (version === null) {
    // Migration not applied: company-wide voice documents only.
    const { data } = await supabase
      .from("documents")
      .select("title, kind, body")
      .eq("business_id", businessId)
      .in("kind", PACK_KINDS)
      .or(APPROVED_MESSAGING_ONLY)
      .order("updated_at", { ascending: false })
      .limit(6);
    docs = (data ?? []) as PackDoc[];
  } else {
    const [docRes, entRes] = await Promise.all([
      supabase
        .from("documents")
        .select("title, kind, body, scope_key")
        .eq("business_id", businessId)
        .in("scope_key", scopes)
        .in("kind", PACK_KINDS)
        .or(APPROVED_MESSAGING_ONLY)
        .order("approved_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(8),
      supabase
        .from("kg_entities")
        .select("name, entity_type, description")
        .eq("business_id", businessId)
        .in("scope_key", scopes)
        .order("mention_count", { ascending: false })
        .order("name", { ascending: true })
        .limit(25),
    ]);
    docs = (docRes.data ?? []) as PackDoc[];
    entities = entRes.data ?? [];
  }
  // Messaging first, then brand, policy, pricing (approved/newest within each).
  docs.sort((a, b) => PACK_KINDS.indexOf(a.kind) - PACK_KINDS.indexOf(b.kind));
  const pack = formatPack(docs, entities);
  cache.set(key, pack);
  return pack;
}

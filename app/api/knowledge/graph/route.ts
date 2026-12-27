import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

// Top 150 entities by mentions (one scope, or every scope when scope_key is
// omitted) and the relations among them.
async function handleGet(request: Request) {
  const scopeKey = new URL(request.url).searchParams.get("scope_key")?.trim() || null;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const supabase = getSupabase();

  let entQuery = supabase
    .from("kg_entities")
    .select("id, name, entity_type, description, scope_key, mention_count")
    .eq("business_id", business.id);
  if (scopeKey) entQuery = entQuery.eq("scope_key", scopeKey);
  const { data: entities, error } = await entQuery.order("mention_count", { ascending: false }).limit(150);
  if (error) return NextResponse.json({ error: `knowledge graph not ready: ${error.message}` }, { status: 500 });

  const ids = new Set((entities ?? []).map((e) => e.id as string));
  if (!ids.size) return NextResponse.json({ entities: [], relations: [] });
  const { data: rels, error: relErr } = await supabase
    .from("kg_relations")
    .select("id, source_entity_id, target_entity_id, relation, description, weight, document_id")
    .eq("business_id", business.id)
    .in("source_entity_id", [...ids])
    .order("weight", { ascending: false })
    .limit(1000);
  if (relErr) return NextResponse.json({ error: relErr.message }, { status: 500 });
  return NextResponse.json({
    entities,
    relations: (rels ?? []).filter((r) => ids.has(r.target_entity_id as string)),
  });
}

export const GET = guarded(handleGet);

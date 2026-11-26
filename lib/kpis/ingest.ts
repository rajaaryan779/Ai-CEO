import { getSupabase } from "@/lib/supabase/server";
import { validatePoints, type IntakeSource } from "@/lib/kpis/intake";

export async function ingestKpis(input: unknown, source: IntakeSource) {
  const checked = validatePoints(input);
  if (!checked.ok) return { status: 400, body: { error: checked.error } };

  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return { status: 400, body: { error: "no business seeded" } };

  const { error } = await supabase
    .from("kpi_snapshots")
    .insert(checked.points.map((p) => ({ ...p, business_id: business.id, source })));
  if (error) return { status: 500, body: { error: error.message } };

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "system",
    type: "kpi_ingested",
    payload: { source, count: checked.points.length, metrics: [...new Set(checked.points.map((p) => p.metric))] },
  });

  return { status: 200, body: { inserted: checked.points.length } };
}

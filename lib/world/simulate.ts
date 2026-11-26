import { getSupabase } from "@/lib/supabase/server";

type PredictedEffect = { metric: string; expected_delta: number };

// ponytail: STEVE_PLAN.md 2.7 MVP simulator — nudges the predicted metric by
// a fraction of the CEO's own predicted_effect plus noise, instead of a real
// KPI model reacting to the actual tool result. Upgrade path: react to what
// the tool actually did, not just what was predicted before it ran.
export async function simulateKpiEffect(businessId: string, effect: PredictedEffect) {
  const supabase = getSupabase();

  const { data: latest } = await supabase
    .from("kpi_snapshots")
    .select("value")
    .eq("business_id", businessId)
    .eq("metric", effect.metric)
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();

  const current = latest ? Number(latest.value) : 0;
  const realized = effect.expected_delta * (0.4 + Math.random() * 0.4);
  const noise = Math.abs(effect.expected_delta || 1) * 0.15 * (Math.random() * 2 - 1);
  const next = Math.round((current + realized + noise) * 100) / 100;
  const delta = Math.round((next - current) * 100) / 100;

  await supabase.from("kpi_snapshots").insert({ business_id: businessId, metric: effect.metric, value: next });
  return { value: next, delta };
}

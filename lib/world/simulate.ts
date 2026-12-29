import { getSupabase } from "@/lib/supabase/server";
import { realDelta } from "@/lib/agents/feedback";

type PredictedEffect = { metric: string; expected_delta: number };

// The metric's real change since `since`, from ingested (non-simulated) snapshots
// (kpi_snapshots.source, 20261124010000_kpi_source.sql). Null when there is no
// real before/after pair, or the source column isn't there yet.
export async function realKpiDelta(businessId: string, metric: string, since: string) {
  const latest = (side: "lte" | "gt") =>
    getSupabase()
      .from("kpi_snapshots")
      .select("value, ts")
      .eq("business_id", businessId)
      .eq("metric", metric)
      .neq("source", "simulated")
      [side]("ts", since)
      .order("ts", { ascending: false })
      .limit(1);
  const [before, after] = await Promise.all([latest("lte"), latest("gt")]);
  if (before.error || after.error) return null;
  return realDelta([...(before.data ?? []), ...(after.data ?? [])], since);
}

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

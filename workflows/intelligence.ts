import { getSupabase } from "@/lib/supabase/server";

async function snapshotCountStep(businessId: string): Promise<number> {
  "use step";
  const { count } = await getSupabase()
    .from("competitor_snapshots")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId);
  return count ?? 0;
}

async function logIntelligenceTickStep(businessId: string, snapshots: number) {
  "use step";
  await getSupabase().from("events").insert({
    business_id: businessId,
    agent: "marketing",
    type: "intelligence_refresh",
    payload: { snapshots },
  });
}

/**
 * Durable workflow entry point for scheduled product/competitor intelligence refreshes.
 */
export async function refreshIntelligenceWorkflow(businessId: string) {
  "use workflow";
  const snapshots = await snapshotCountStep(businessId);
  await logIntelligenceTickStep(businessId, snapshots);
  return { businessId, snapshots };
}

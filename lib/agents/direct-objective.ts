import { getSupabase } from "@/lib/supabase/server";

export const DIRECT_OBJECTIVE_TEXT = "Direct Agent Delegations";

// Work the founder starts directly (chat delegation, a tool run by hand) hangs off this objective.
export async function getOrCreateDirectObjective(businessId: string): Promise<string> {
  const supabase = getSupabase();
  const { data: existing } = await supabase
    .from("objectives")
    .select("id")
    .eq("business_id", businessId)
    .eq("text", DIRECT_OBJECTIVE_TEXT)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data: created, error } = await supabase
    .from("objectives")
    .insert({
      business_id: businessId,
      text: DIRECT_OBJECTIVE_TEXT,
      target_metric: "tasks_completed",
      target_value: 10,
      deadline: new Date(Date.now() + 30 * 864e5).toISOString(),
      kind: "goal",
    })
    .select("id")
    .single();
  if (error || !created) throw new Error(error?.message ?? "Failed to create delegation objective");
  return created.id;
}

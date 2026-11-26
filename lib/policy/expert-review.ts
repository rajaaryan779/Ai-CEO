import { getSupabase } from "@/lib/supabase/server";
import { signOffProblem } from "@/lib/policy/sign-off";

// Is the business regulated, and who may sign off its public content.
// Reads the raw profile flag so a profile that fails validation elsewhere
// still keeps the gate on.
export async function signOffContext(businessId: string) {
  const supabase = getSupabase();
  const [{ data: business }, { data: experts }] = await Promise.all([
    supabase.from("businesses").select("profile").eq("id", businessId).single(),
    supabase.from("team_members").select("id, name").eq("business_id", businessId).eq("expert_reviewer", true),
  ]);
  const regulated = (business?.profile as { regulated?: unknown } | null)?.regulated === true;
  return { regulated, experts: (experts ?? []) as { id: string; name: string }[] };
}

// The one check every publish tool runs before anything goes out.
export async function assertSignedOff(businessId: string, reviewedBy: string | null) {
  const { regulated, experts } = await signOffContext(businessId);
  const problem = signOffProblem(regulated, reviewedBy, experts.map((e) => e.id));
  if (problem) throw new Error(problem);
}

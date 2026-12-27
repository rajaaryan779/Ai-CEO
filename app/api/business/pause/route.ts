import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { guarded } from "@/lib/auth/guard";

// Kill switch (STEVE_PLAN.md 2.8): toggles the single seeded business
// between active/paused. Paused blocks new planning and task execution
// (see lib/agents/ceo.ts and lib/agents/department.ts) but never blocks a
// human approving/rejecting an already-paused task — that's a deliberate
// override, not an autonomous run.
async function handlePost() {
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const next = business.status === "paused" ? "active" : "paused";
  const { error } = await supabase.from("businesses").update({ status: next }).eq("id", business.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ status: next });
}

export const POST = guarded(handlePost);

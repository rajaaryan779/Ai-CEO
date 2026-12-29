import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { guarded } from "@/lib/auth/guard";

// Kill switch (STEVE_PLAN.md 2.8): toggles the single seeded business
// between active/paused. Paused blocks new planning and task execution
// (see lib/agents/ceo.ts and lib/agents/department.ts) but never blocks a
// human approving/rejecting an already-paused task — that's a deliberate
// override, not an autonomous run.
// Body (optional): {paused: boolean}, the state wanted. Without it the status toggles.
async function handlePost(request: Request) {
  const body = await request.json().catch(() => null);
  const wanted = body?.paused;
  if (wanted !== undefined && typeof wanted !== "boolean") {
    return NextResponse.json({ error: "paused must be true or false" }, { status: 400 });
  }
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const next = (wanted ?? business.status !== "paused") ? "paused" : "active";
  if (next === business.status) return NextResponse.json({ status: next, changed: false });
  // Conditional on the status read above, so two clicks racing can't both flip it.
  const { data: updated, error } = await supabase
    .from("businesses")
    .update({ status: next })
    .eq("id", business.id)
    .eq("status", business.status)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!updated?.length) return NextResponse.json({ error: "status changed meanwhile, try again" }, { status: 409 });

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "system",
    type: next === "paused" ? "business_paused" : "business_resumed",
    payload: { from: business.status },
  });
  return NextResponse.json({ status: next, changed: true });
}

export const POST = guarded(handlePost);

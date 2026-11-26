import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { getSupabase } from "@/lib/supabase/server";
import { spendBlockedReason } from "@/lib/policy/budget";
import { distillLessonsWorkflow } from "@/workflows/lessons";

export async function POST() {
  const { data: business } = await getSupabase()
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (business.status === "paused") {
    return NextResponse.json({ error: "agents are paused — resume them first" }, { status: 400 });
  }
  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });

  await start(distillLessonsWorkflow);
  return NextResponse.json({ started: true });
}

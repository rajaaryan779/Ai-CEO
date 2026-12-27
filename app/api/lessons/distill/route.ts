import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { spendBlockedReason } from "@/lib/policy/budget";
import { guarded } from "@/lib/auth/guard";

async function handlePost() {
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

  await enqueue({ kind: "lessons" });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

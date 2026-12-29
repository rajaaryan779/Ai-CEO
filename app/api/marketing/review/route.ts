import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { executivesBlockedReason } from "@/lib/agents/executives";
import { guarded } from "@/lib/auth/guard";

// Starts the weekly Marketing review (facts computed in code, the model writes the report).
// ponytail: on demand only, like the executive reviews; add a weekly schedule once deployed.
async function handlePost() {
  const { data: business } = await getSupabase()
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const blocked = await executivesBlockedReason(business, "marketing");
  if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });

  await enqueue({ kind: "executives", ids: ["marketing"] });
  return NextResponse.json({ started: ["marketing"] });
}

export const POST = guarded(handlePost);

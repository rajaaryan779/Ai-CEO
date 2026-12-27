import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { EXECUTIVE_ORDER, executivesBlockedReason } from "@/lib/agents/executives";
import { expireOverdueApprovals } from "@/lib/policy/approvals";
import { guarded } from "@/lib/auth/guard";

// Runs all executives in order, or just one with { only: "cfo" | "coo" | "chief_of_staff" }.
async function handlePost(request: Request) {
  const body = await request.json().catch(() => null);
  const ids = EXECUTIVE_ORDER.filter((id) => !body?.only || id === body.only);
  if (!ids.length) return NextResponse.json({ error: `unknown executive '${body?.only}'` }, { status: 400 });

  const { data: business } = await getSupabase()
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const blocked = await executivesBlockedReason(business, ids[0]);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });
  await expireOverdueApprovals(business.id);

  await enqueue({ kind: "executives", ids });
  return NextResponse.json({ started: ids });
}

export const POST = guarded(handlePost);

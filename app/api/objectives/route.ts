import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { planForObjective } from "@/lib/agents/ceo";
import { spendBlockedReason } from "@/lib/policy/budget";
import { expireOverdueApprovals } from "@/lib/policy/approvals";
import { guarded } from "@/lib/auth/guard";

async function handlePost(request: Request) {
  const body = await request.json();
  const { text, target_metric, target_value, deadline } = body as {
    text?: string;
    target_metric?: string;
    target_value?: number;
    deadline?: string;
  };
  if (!text || !target_metric || target_value === undefined) {
    return NextResponse.json(
      { error: "text, target_metric and target_value are required" },
      { status: 400 },
    );
  }

  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) {
    return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  }
  // Checked here too (not just inside planForObjective) so a blocked plan
  // never leaves behind an objective with no tasks and no way to retry it.
  if (business.status === "paused") {
    return NextResponse.json(
      { error: "business is paused — resume it from the dashboard before planning" },
      { status: 400 },
    );
  }
  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) return NextResponse.json({ error: blocked }, { status: 400 });
  await expireOverdueApprovals(business.id);

  const { data: objective, error } = await supabase
    .from("objectives")
    .insert({ business_id: business.id, text, target_metric, target_value, deadline })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let tasks;
  try {
    tasks = await planForObjective(objective.id);
  } catch (err) {
    // planForObjective can still fail after this point (a race, or any other
    // error) — don't leave a dead objective behind with no tasks to retry.
    await supabase.from("objectives").delete().eq("id", objective.id);
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }

  // Run the planned tasks in the background, one at a time (real model calls:
  // slow, real cost). A risky one still stops at needs_approval for a human.
  if (tasks?.length) {
    await enqueue({ kind: "objective", objectiveId: objective.id, taskIds: tasks.map((t) => t.id) });
  }

  return NextResponse.json({ objective, tasks });
}

export const POST = guarded(handlePost);

import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { getSupabase } from "@/lib/supabase/server";
import { planForObjective } from "@/lib/agents/ceo";
import { runObjectiveWorkflow } from "@/workflows/task-run";
import { spendBlockedReason } from "@/lib/policy/budget";
import { DispatchGoalSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";

export async function POST(request: Request) {
  const parsed = DispatchGoalSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid goal" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (business.status === "paused") {
    return NextResponse.json({ error: "business is paused — resume it before dispatching" }, { status: 400 });
  }

  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) return NextResponse.json({ error: blocked }, { status: 402 });

  const supabase = getSupabase();
  const { data: objective, error } = await supabase
    .from("objectives")
    .insert({
      business_id: business.id,
      text: parsed.data.text,
      target_metric: parsed.data.target_metric,
      target_value: parsed.data.target_value,
      deadline: new Date(Date.now() + 7 * 864e5).toISOString(),
      kind: "goal",
    })
    .select()
    .single();
  if (error || !objective) return NextResponse.json({ error: error?.message ?? "failed to create objective" }, { status: 500 });

  let tasks: Awaited<ReturnType<typeof planForObjective>>;
  try {
    tasks = await planForObjective(objective.id);
  } catch (err) {
    await supabase.from("objectives").delete().eq("id", objective.id);
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
  if (parsed.data.run_now && tasks.length > 0) {
    await start(runObjectiveWorkflow, [objective.id, tasks.map((t) => t.id)]);
  }
  return NextResponse.json({ objective, tasks });
}

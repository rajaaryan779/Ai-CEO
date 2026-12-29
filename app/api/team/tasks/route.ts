import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { followupsObjectiveId } from "@/lib/agents/recommendations";
import { announceHumanTask } from "@/lib/agents/human";
import { teamFor } from "@/lib/team";
import { guarded } from "@/lib/auth/guard";

const AssignSchema = z.object({
  assignee_id: z.string({ error: "pick a person" }).min(1, { error: "pick a person" }),
  description: z.string({ error: "describe the task" }).trim().min(3, { error: "describe the task" }).max(1000),
  objective_id: z.string().optional(),
});

// The founder gives a task directly to a team member.
async function handlePost(request: Request) {
  const parsed = AssignSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const assignee = (await teamFor(business.id)).find((m) => m.id === parsed.data.assignee_id);
  if (!assignee) return NextResponse.json({ error: "that person isn't on the team" }, { status: 400 });

  let objectiveId = parsed.data.objective_id;
  if (objectiveId) {
    const { data: goal } = await supabase
      .from("objectives")
      .select("id")
      .eq("id", objectiveId)
      .eq("business_id", business.id)
      .maybeSingle();
    if (!goal) return NextResponse.json({ error: "objective not found" }, { status: 400 });
  } else {
    objectiveId = await followupsObjectiveId(business.id);
  }

  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      objective_id: objectiveId,
      agent: "human",
      assignee_id: assignee.id,
      status: "queued",
      description: parsed.data.description,
    })
    .select("id, description")
    .single();
  if (error || !task) return NextResponse.json({ error: error?.message ?? "could not create the task" }, { status: 500 });

  await announceHumanTask(business.id, task, assignee, "founder");
  return NextResponse.json({ id: task.id });
}

export const POST = guarded(handlePost);

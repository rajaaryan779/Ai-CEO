import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { getSupabase } from "@/lib/supabase/server";
import { isUuid } from "@/lib/api/guards";
import { guarded } from "@/lib/auth/guard";

// The founder asks the CEO to review a goal now, even if some of its tasks are still waiting.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: objective } = isUuid(id)
    ? await getSupabase().from("objectives").select("status, businesses(status), tasks(status)").eq("id", id).maybeSingle()
    : { data: null };
  if (!objective) return NextResponse.json({ error: "goal not found" }, { status: 404 });
  if (objective.status !== "active") return NextResponse.json({ error: `this goal is already ${objective.status}` }, { status: 409 });
  if ((objective.businesses as unknown as { status: string } | null)?.status === "paused") {
    return NextResponse.json({ error: "agents are paused; resume them first" }, { status: 400 });
  }
  if (!objective.tasks.length) return NextResponse.json({ error: "this goal has no tasks to review" }, { status: 400 });
  if (objective.tasks.some((t) => t.status === "running")) {
    return NextResponse.json({ error: "a department is still working on this goal; review it when that finishes" }, { status: 409 });
  }
  // Optional: the founder's answer to the CEO's question.
  const body = (await request.json().catch(() => null)) as { note?: unknown } | null;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "";
  await enqueue({ kind: "ceo_review", objectiveId: id, note });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

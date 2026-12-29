import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { recordSignOff } from "@/lib/agents/department";
import { getSupabase } from "@/lib/supabase/server";
import { isUuid, taskGate } from "@/lib/api/guards";
import { guarded } from "@/lib/auth/guard";

// Body (optional): {reviewer_id}, the expert reviewer signing off a regulated
// business's public draft. It is stored before the tool runs.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: task } = isUuid(id)
    ? await getSupabase().from("tasks").select("status").eq("id", id).maybeSingle()
    : { data: null };
  const problem = taskGate(task, "needs_approval");
  if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });
  const body = await request.json().catch(() => null);
  const reviewerId = typeof body?.reviewer_id === "string" && body.reviewer_id ? body.reviewer_id : null;
  const refused = await recordSignOff(id, reviewerId);
  if (refused) return NextResponse.json({ error: refused }, { status: 400 });
  await enqueue({ kind: "approve", taskId: id });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

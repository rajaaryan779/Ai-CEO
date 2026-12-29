import { NextResponse } from "next/server";
import { completeHumanTask } from "@/lib/agents/human";
import { enqueue } from "@/lib/jobs/queue";
import { guarded } from "@/lib/auth/guard";

// A team member reports back on their task: { outcome: "done" | "blocked", note? }.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const outcome = body?.outcome;
  if (outcome !== "done" && outcome !== "blocked") {
    return NextResponse.json({ error: 'outcome must be "done" or "blocked"' }, { status: 400 });
  }
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const result = await completeHumanTask(id, outcome, note);
  if (result.status === 200) await enqueue({ kind: "task_ended", taskId: id });
  return NextResponse.json(result.body, { status: result.status });
}

export const POST = guarded(handlePost);

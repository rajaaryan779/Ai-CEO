import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { completeHumanTask } from "@/lib/agents/human";
import { taskEndedWorkflow } from "@/workflows/task-run";

// A team member reports back on their task: { outcome: "done" | "blocked", note? }.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const outcome = body?.outcome;
  if (outcome !== "done" && outcome !== "blocked") {
    return NextResponse.json({ error: 'outcome must be "done" or "blocked"' }, { status: 400 });
  }
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const result = await completeHumanTask(id, outcome, note);
  if (result.status === 200) await start(taskEndedWorkflow, [id]);
  return NextResponse.json(result.body, { status: result.status });
}

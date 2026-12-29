import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { resolveApproval } from "@/lib/agents/department";
import { taskEndedWorkflow } from "@/workflows/task-run";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const result = await resolveApproval(id, false);
    await start(taskEndedWorkflow, [id]);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { approveTaskWorkflow } from "@/workflows/task-run";
import { recordSignOff } from "@/lib/agents/department";

// Body (optional): {reviewer_id}, the expert reviewer signing off a regulated
// business's public draft. It is stored before the tool runs.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const reviewerId = typeof body?.reviewer_id === "string" && body.reviewer_id ? body.reviewer_id : null;
  const refused = await recordSignOff(id, reviewerId);
  if (refused) return NextResponse.json({ error: refused }, { status: 400 });
  await start(approveTaskWorkflow, [id]);
  return NextResponse.json({ started: true });
}

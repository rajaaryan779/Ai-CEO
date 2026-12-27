import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { recordSignOff } from "@/lib/agents/department";
import { guarded } from "@/lib/auth/guard";

// Body (optional): {reviewer_id}, the expert reviewer signing off a regulated
// business's public draft. It is stored before the tool runs.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const reviewerId = typeof body?.reviewer_id === "string" && body.reviewer_id ? body.reviewer_id : null;
  const refused = await recordSignOff(id, reviewerId);
  if (refused) return NextResponse.json({ error: refused }, { status: 400 });
  await enqueue({ kind: "approve", taskId: id });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

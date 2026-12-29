import { NextResponse } from "next/server";
import { resolveApproval } from "@/lib/agents/department";
import { enqueue } from "@/lib/jobs/queue";
import { guarded } from "@/lib/auth/guard";

async function handlePost(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const result = await resolveApproval(id, false);
    await enqueue({ kind: "task_ended", taskId: id });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export const POST = guarded(handlePost);

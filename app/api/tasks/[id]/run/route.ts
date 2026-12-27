import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { guarded } from "@/lib/auth/guard";

async function handlePost(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await enqueue({ kind: "task", taskId: id });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

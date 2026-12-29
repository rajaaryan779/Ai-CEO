import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { isUuid, taskGate } from "@/lib/api/guards";
import { enqueue } from "@/lib/jobs/queue";
import { guarded } from "@/lib/auth/guard";

async function handlePost(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: task } = isUuid(id)
    ? await getSupabase().from("tasks").select("status").eq("id", id).maybeSingle()
    : { data: null };
  const problem = taskGate(task, "queued");
  if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });
  await enqueue({ kind: "task", taskId: id });
  return NextResponse.json({ started: true });
}

export const POST = guarded(handlePost);

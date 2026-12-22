import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { runSingleTaskWorkflow } from "@/workflows/task-run";
import { getSupabase } from "@/lib/supabase/server";
import { isUuid, taskGate } from "@/lib/api/guards";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: task } = isUuid(id)
    ? await getSupabase().from("tasks").select("status").eq("id", id).maybeSingle()
    : { data: null };
  const problem = taskGate(task, "queued");
  if (problem) return NextResponse.json({ error: problem.error }, { status: problem.status });
  await start(runSingleTaskWorkflow, [id]);
  return NextResponse.json({ started: true });
}

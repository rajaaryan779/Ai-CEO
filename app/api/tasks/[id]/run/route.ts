import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { runSingleTaskWorkflow } from "@/workflows/task-run";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await start(runSingleTaskWorkflow, [id]);
  return NextResponse.json({ started: true });
}

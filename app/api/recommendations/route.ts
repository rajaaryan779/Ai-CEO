import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { acceptRecommendation } from "@/lib/agents/recommendations";
import { guarded } from "@/lib/auth/guard";

// Turns one executive recommendation into a department task and runs it
// through the normal flow (tool choice, policy check, approvals).
// ponytail: no login check, same as every other dashboard route today.
async function handlePost(request: Request) {
  const body = await request.json().catch(() => null);
  const reportId = typeof body?.reportId === "string" ? body.reportId : null;
  const index = Number.isInteger(body?.index) && body.index >= 0 ? (body.index as number) : null;
  if (!reportId || index === null) {
    return NextResponse.json({ error: "reportId and a non-negative index are required" }, { status: 400 });
  }

  const result = await acceptRecommendation(reportId, index);
  if (result.status === 200 && "taskId" in result.body && result.body.taskId) {
    await enqueue({ kind: "task", taskId: result.body.taskId });
  }
  return NextResponse.json(result.body, { status: result.status });
}

export const POST = guarded(handlePost);

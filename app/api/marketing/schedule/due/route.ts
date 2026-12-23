import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { queueDuePosts } from "@/lib/marketing/due";
import { approvalTimerWorkflow } from "@/workflows/task-run";

// Sends posts whose time has come to the founder for approval. Never publishes by itself.
export async function POST() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (business.status === "paused") return NextResponse.json({ error: "business is paused" }, { status: 400 });
  try {
    const result = await queueDuePosts(business.id);
    for (const w of result.waiting) await start(approvalTimerWorkflow, [w.task_id]);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { enqueue } from "@/lib/jobs/queue";
import { approveCampaign, CampaignError, cancelCampaign } from "@/lib/campaigns/flow";
import { guarded } from "@/lib/auth/guard";

// POST {action: "approve" | "cancel"}
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { action } = (await request.json().catch(() => ({}))) as { action?: string };
  try {
    if (action === "approve") {
      const { campaign, objective, tasks } = await approveCampaign(id);
      // The halfway check and the end readout are run by the scheduled sweep (lib/jobs/sweep.ts).
      if (tasks.length) await enqueue({ kind: "objective", objectiveId: objective.id, taskIds: tasks.map((t) => t.id) });
      return NextResponse.json({ campaign, tasks });
    }
    if (action === "cancel") return NextResponse.json({ campaign: await cancelCampaign(id) });
    return NextResponse.json({ error: 'action must be "approve" or "cancel"' }, { status: 400 });
  } catch (err) {
    const status = err instanceof CampaignError ? err.status : 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}

export const POST = guarded(handlePost);

import { NextResponse } from "next/server";
import { start } from "workflow/api";
import { approveCampaign, CampaignError, cancelCampaign } from "@/lib/campaigns/flow";
import { runObjectiveWorkflow } from "@/workflows/task-run";
import { campaignWorkflow } from "@/workflows/campaign";

// POST {action: "approve" | "cancel"}
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { action } = (await request.json().catch(() => ({}))) as { action?: string };
  try {
    if (action === "approve") {
      const { campaign, objective, tasks } = await approveCampaign(id);
      if (tasks.length) await start(runObjectiveWorkflow, [objective.id, tasks.map((t) => t.id)]);
      await start(campaignWorkflow, [id]);
      return NextResponse.json({ campaign, tasks });
    }
    if (action === "cancel") return NextResponse.json({ campaign: await cancelCampaign(id) });
    return NextResponse.json({ error: 'action must be "approve" or "cancel"' }, { status: 400 });
  } catch (err) {
    const status = err instanceof CampaignError ? err.status : 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}

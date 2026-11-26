import { NextResponse } from "next/server";
import { CampaignError, createCampaign } from "@/lib/campaigns/flow";

export async function POST(request: Request) {
  try {
    const campaign = await createCampaign(await request.json().catch(() => null));
    return NextResponse.json({ campaign });
  } catch (err) {
    const status = err instanceof CampaignError ? err.status : 500;
    return NextResponse.json({ error: (err as Error).message }, { status });
  }
}

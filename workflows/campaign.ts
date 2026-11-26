import { sleep } from "workflow";
import { campaignMidpoint, campaignReadout, campaignTimes } from "@/lib/campaigns/flow";

async function timesStep(id: string) {
  "use step";
  return campaignTimes(id);
}

async function midpointStep(id: string) {
  "use step";
  await campaignMidpoint(id);
}

async function readoutStep(id: string) {
  "use step";
  const done = await campaignReadout(id);
  return done?.status ?? null;
}

// One run per approved campaign. Both sleeps are durable: they survive restarts
// and cost nothing while waiting. A cancelled campaign makes both steps no-ops.
export async function campaignWorkflow(id: string) {
  "use workflow";
  const times = await timesStep(id);
  if (!times) return null;
  await sleep(times.mid);
  await midpointStep(id);
  await sleep(times.end);
  return readoutStep(id);
}

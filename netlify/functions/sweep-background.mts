// Expires unanswered approvals and runs campaign checkpoints. Started by sweep.mts.
import type { Config } from "@netlify/functions";
import { bearerMatches } from "../../lib/jobs/secret";
import { sweep } from "../../lib/jobs/sweep";

const sweepBackground = async (request: Request) => {
  if (request.method !== "POST" || !bearerMatches(request.headers.get("authorization"), process.env.JOBS_SECRET)) return;
  console.log("sweep:", JSON.stringify(await sweep()));
};

export default sweepBackground;

export const config: Config = { background: true };

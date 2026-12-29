// Runs agent work for up to 15 minutes. Only the app itself can start it.
import type { Config } from "@netlify/functions";
import { bearerMatches } from "../../lib/jobs/secret";
import { parseJob } from "../../lib/jobs/types";
import { runJob } from "../../lib/jobs/run";

const jobsBackground = async (request: Request) => {
  if (request.method !== "POST" || !bearerMatches(request.headers.get("authorization"), process.env.JOBS_SECRET)) return;
  const job = parseJob(await request.json().catch(() => null));
  if (job) await runJob(job);
};

export default jobsBackground;

export const config: Config = { background: true };

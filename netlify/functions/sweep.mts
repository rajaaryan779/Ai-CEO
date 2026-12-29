// Every 15 minutes (scheduled functions have no public address). The background
// half also queues due posts for the founder's approval.
import type { Config } from "@netlify/functions";

const sweepSchedule = async () => {
  const { URL: site, JOBS_SECRET: secret } = process.env;
  if (!site || !secret) return;
  await fetch(new URL("/.netlify/functions/sweep-background", site), { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
};

export default sweepSchedule;

export const config: Config = { schedule: "*/15 * * * *" };

// Every 15 minutes (scheduled functions have no public address).
import type { Config } from "@netlify/functions";

export default async () => {
  const { URL: site, JOBS_SECRET: secret } = process.env;
  if (!site || !secret) return;
  await fetch(new URL("/.netlify/functions/sweep-background", site), { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
};

export const config: Config = { schedule: "*/15 * * * *" };

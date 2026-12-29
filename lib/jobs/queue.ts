import { after } from "next/server";
import { isServerless } from "@/lib/jobs/secret";
import type { Job } from "@/lib/jobs/types";

export const JOBS_PATH = "/.netlify/functions/jobs-background";

// Locally the job runs after the response. On Netlify it is handed to a
// background function, which may run for 15 minutes. The address comes from the
// server's own settings, never from the request, so the secret can't be sent elsewhere.
export async function enqueue(job: Job): Promise<void> {
  if (!isServerless()) {
    const run = async () => {
      const { runJob } = await import("@/lib/jobs/run");
      await runJob(job);
    };
    try {
      after(run);
    } catch {
      void run(); // no request to wait for: the local timer (instrumentation.ts)
    }
    return;
  }
  const base = process.env.JOBS_BASE_URL || process.env.URL;
  const secret = process.env.JOBS_SECRET;
  if (!base || !secret) throw new Error("Set JOBS_SECRET on the server so agents can run in the background");
  const res = await fetch(new URL(JOBS_PATH, base), {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify(job),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`could not start the background job (${res.status})`);
}

import { runExecutive, type ReviewerId } from "@/lib/agents/executives";

async function runExecutiveStep(id: ReviewerId) {
  "use step";
  try {
    await runExecutive(id);
  } catch {
    // already logged as an agent_error event inside runExecutive; the next executive still runs
  }
}

// In order (CFO, COO, then Chief of Staff), so the daily brief can quote the other two reports.
// ponytail: runs on demand only; add a daily schedule (sleep("1d") loop or cron) once deployed.
export async function runExecutivesWorkflow(ids: ReviewerId[]) {
  "use workflow";
  for (const id of ids) {
    await runExecutiveStep(id);
  }
}

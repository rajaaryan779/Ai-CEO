import { runObjectiveWorkflow, runSingleTaskWorkflow, approveTaskWorkflow } from "@/workflows/task-run";
import { runExecutivesWorkflow } from "@/workflows/executives";
import { distillLessonsWorkflow } from "@/workflows/lessons";
import type { ReviewerId } from "@/lib/agents/executives";
import type { Job } from "@/lib/jobs/types";

// Never throws: a retried job would call the model, and be billed, again.
export async function runJob(job: Job): Promise<void> {
  try {
    if (job.kind === "objective") await runObjectiveWorkflow(job.objectiveId, job.taskIds);
    else if (job.kind === "task") await runSingleTaskWorkflow(job.taskId);
    else if (job.kind === "approve") await approveTaskWorkflow(job.taskId);
    else if (job.kind === "executives") await runExecutivesWorkflow(job.ids as ReviewerId[]);
    else await distillLessonsWorkflow();
  } catch (err) {
    console.error(`job ${job.kind} failed:`, (err as Error).message);
  }
}

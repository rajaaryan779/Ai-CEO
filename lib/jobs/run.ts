import {
  approveTaskWorkflow,
  ceoReviewWorkflow,
  runChosenToolWorkflow,
  runObjectiveWorkflow,
  runSingleTaskWorkflow,
  taskEndedWorkflow,
} from "@/workflows/task-run";
import { refreshIntelligenceWorkflow } from "@/workflows/intelligence";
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
    else if (job.kind === "chosen_tool") await runChosenToolWorkflow(job.taskId, { tool: job.tool, params: job.params });
    else if (job.kind === "task_ended") await taskEndedWorkflow(job.taskId);
    else if (job.kind === "ceo_review") await ceoReviewWorkflow(job.objectiveId, job.note);
    else if (job.kind === "monitor") await refreshIntelligenceWorkflow(job.businessId, job.trigger);
    else await distillLessonsWorkflow();
  } catch (err) {
    console.error(`job ${job.kind} failed:`, (err as Error).message);
  }
}

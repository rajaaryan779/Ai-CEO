import { distillLessons } from "@/lib/agents/lessons";

async function distillStep() {
  "use step";
  try {
    return await distillLessons();
  } catch (err) {
    // a bad model reply shouldn't retry and re-bill; the founder can run it again.
    // distillLessons already logged an agent_error event for model failures.
    console.error("distill lessons failed:", (err as Error).message);
    return { error: (err as Error).message };
  }
}

export async function distillLessonsWorkflow() {
  "use workflow";
  return distillStep();
}

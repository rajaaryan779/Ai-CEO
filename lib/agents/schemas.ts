import { z } from "zod";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { MARKETING_BOTS } from "@/lib/marketing/bots";

const PlanTaskSchema = z.object({
  agent: z.enum([...DEPARTMENT_IDS, "human"] as [string, ...string[]]),
  // Only for agent "human": the team member's name.
  assignee: z.string().optional(),
  // Only for agent "marketing": the specialist bot that should do it. An
  // unknown id is dropped rather than failing the whole plan.
  bot_id: z.enum(MARKETING_BOTS.map((b) => b.id) as [string, ...string[]]).optional().catch(undefined),
  description: z.string().describe("A concrete, single action for the agent to take"),
  priority: z.enum(["critical", "high", "medium", "low"]),
  predicted_effect: z.object({
    metric: z.string(),
    expected_delta: z.number(),
    window_hours: z.number(),
    confidence: z.number().min(0).max(1),
  }),
});
export type PlanTask = z.infer<typeof PlanTaskSchema>;

export const PlanSchema = z.object({
  tasks: z.array(PlanTaskSchema).min(1).max(5),
  // For the decision log. Defaults keep a plan valid if the model leaves them out.
  rationale: z.string().default("No rationale given."),
  alternatives: z.array(z.object({ option: z.string(), why_not: z.string() })).default([]),
});
export type Plan = z.infer<typeof PlanSchema>;

// The CEO's review once a goal's tasks have ended (lib/agents/ceo-review.ts).
export const ReviewSchema = z.object({
  summary: z.string(),
  lagging: z.array(z.object({ area: z.string(), issue: z.string(), fix: z.string() })).default([]),
  verdict: z.enum(["complete", "continue", "ask_founder"]),
  question: z.string().nullish(),
  tasks: z.array(PlanTaskSchema).max(3).default([]),
});

// Executive reviews (CFO, COO, Chief of Staff). An unexpected severity becomes
// "info" instead of failing the whole report.
export const ReportSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  findings: z.array(
    z.object({
      title: z.string(),
      detail: z.string(),
      severity: z.enum(["info", "warning", "critical"]).catch("info"),
    }),
  ),
  recommendations: z.array(z.object({ action: z.string(), owner: z.string(), why: z.string() })),
});
export type Report = z.infer<typeof ReportSchema>;

// A department agent's answer: one of its own tools, the params, and why.
export const actionSchema = (tools: readonly [string, ...string[]]) =>
  z.object({
    tool: z.enum(tools),
    params: z.record(z.string(), z.unknown()),
    reasoning: z.string(),
  });

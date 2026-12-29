import { getSupabase } from "@/lib/supabase/server";
import { realKpiDelta, simulateKpiEffect } from "@/lib/world/simulate";
import { asPredictedEffect, isMissingColumn, predictionScore, templatedLesson, toolRunScore } from "@/lib/agents/feedback";

type ToolOutcome = { status?: string; ok?: boolean; summary?: string; reason?: string };

// ponytail: STEVE_PLAN.md Flow C folds into one synchronous step instead of a
// delayed workflow. A task with a predicted effect is scored against the real
// (ingested) change in that metric over the task's window when one exists,
// otherwise against simulateKpiEffect's tick, marked `simulated: true`.
// A task without a prediction is scored on its tool result (1 ok, 0 failed),
// so every finished task leaves an outcome. Lessons are a heuristic from the
// score, not a second `claude -p` call per task; distillLessons does the
// model-written pass on demand.
// business_id and basis come from 20261219010000_outcomes_columns.sql; without it the row
// is stored without them, as before.
async function insertOutcome(businessId: string, basis: "measured" | "simulated", row: Record<string, unknown>) {
  const supabase = getSupabase();
  const first = await supabase.from("outcomes").insert({ ...row, business_id: businessId, basis }).select("id").single();
  if (!isMissingColumn(first.error, ["business_id", "basis"])) return first.data;
  return (await supabase.from("outcomes").insert(row).select("id").single()).data;
}

export async function evaluateTask(
  businessId: string,
  taskId: string,
  agent: string,
  tool: string,
  predictedEffect: unknown,
  botId?: string | null,
  // What the tool returned; omitted means it ran without throwing (status "ok").
  toolResult?: ToolOutcome | null,
) {
  const supabase = getSupabase();
  const effect = asPredictedEffect(predictedEffect);

  if (!effect) {
    const result = toolResult ?? { status: "ok" };
    const score = toolRunScore(result);
    const detail = String(result.summary ?? result.reason ?? "").slice(0, 300);
    // A tool's own result really happened, so it counts as measured.
    await insertOutcome(businessId, "measured", {
      task_id: taskId,
      expected_effect: { kind: "tool_run", tool },
      actual_effect: { kind: "tool_run", tool, ok: score === 1, ...(detail ? { summary: detail } : {}) },
      score,
    });
    await supabase.from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent,
      type: "outcome_evaluated",
      payload: { kind: "tool_run", tool, score, bot_id: botId ?? null },
    });
    return { score, lesson: null };
  }

  const { data: task } = await supabase.from("tasks").select("created_at").eq("id", taskId).maybeSingle();
  const real = task?.created_at ? await realKpiDelta(businessId, effect.metric, task.created_at) : null;
  const simulated = real === null;
  let delta: number;
  if (simulated) {
    const sim = await simulateKpiEffect(businessId, effect);
    delta = sim.delta;
    await supabase.from("events").insert({
      business_id: businessId,
      task_id: taskId,
      agent,
      type: "kpi_simulated",
      payload: { metric: effect.metric, value: sim.value },
    });
  } else delta = real;

  const score = predictionScore(effect.expected_delta, delta);

  const outcome = await insertOutcome(businessId, simulated ? "simulated" : "measured", {
    task_id: taskId,
    expected_effect: effect,
    actual_effect: { metric: effect.metric, delta, simulated },
    score,
  });

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent,
    type: "outcome_evaluated",
    payload: { metric: effect.metric, expected_delta: effect.expected_delta, actual_delta: delta, score, simulated },
  });

  const lesson = templatedLesson(agent, tool, effect.metric, score, simulated);
  if (!lesson || !outcome) return { score, lesson: null };

  const row = { agent, text: lesson.text, confidence: lesson.confidence, source_outcome_id: outcome.id };
  const { error } = await supabase.from("lessons").insert({ ...row, business_id: businessId, bot_id: botId ?? null });
  if (isMissingColumn(error, ["business_id", "bot_id"])) await supabase.from("lessons").insert(row);

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent,
    type: "lesson_learned",
    payload: { text: lesson.text, confidence: lesson.confidence, simulated },
  });

  return { score, lesson: lesson.text };
}

import { getSupabase } from "@/lib/supabase/server";
import { simulateKpiEffect } from "@/lib/world/simulate";

type PredictedEffect = { metric: string; expected_delta: number };

// ponytail: STEVE_PLAN.md Flow C folds into one synchronous step instead of a
// delayed workflow — our "measurement window" already happens in
// simulateKpiEffect's one simulated tick, so there's nothing to wait for.
// Lessons are a heuristic from the prediction-vs-actual score, not a second
// `claude -p` call per task: that would double the latency/cost of every
// task for a judgment call ("was this score notable?") plain arithmetic
// already answers. Swap in a real evaluator agent call once that's worth it.
export async function evaluateTask(
  businessId: string,
  taskId: string,
  agent: string,
  tool: string,
  predictedEffect: unknown,
) {
  const effect = predictedEffect as Partial<PredictedEffect> | null;
  if (!effect?.metric || typeof effect.expected_delta !== "number") return null;

  const supabase = getSupabase();
  const { value, delta } = await simulateKpiEffect(businessId, {
    metric: effect.metric,
    expected_delta: effect.expected_delta,
  });

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent,
    type: "kpi_simulated",
    payload: { metric: effect.metric, value },
  });

  const score = Math.max(
    0,
    Math.min(1, 1 - Math.abs(delta - effect.expected_delta) / (Math.abs(effect.expected_delta) + 1)),
  );

  const { data: outcome } = await supabase
    .from("outcomes")
    .insert({
      task_id: taskId,
      expected_effect: effect,
      actual_effect: { metric: effect.metric, delta },
      score,
    })
    .select()
    .single();

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent,
    type: "outcome_evaluated",
    payload: { metric: effect.metric, expected_delta: effect.expected_delta, actual_delta: delta, score },
  });

  let lessonText: string | null = null;
  let confidence = 0;
  if (score >= 0.75) {
    lessonText = `${agent}'s ${tool} calls reliably land close to their predicted effect on ${effect.metric} — trust similar estimates.`;
    confidence = score;
  } else if (score <= 0.35) {
    lessonText = `${agent}'s ${tool} calls tend to land far from their predicted effect on ${effect.metric} — treat predicted deltas for this tool as rough, discount by roughly half.`;
    confidence = 1 - score;
  }

  if (!lessonText || !outcome) return { score, lesson: null };

  await supabase.from("lessons").insert({
    agent,
    text: lessonText,
    confidence,
    source_outcome_id: outcome.id,
  });

  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId,
    agent,
    type: "lesson_learned",
    payload: { text: lessonText, confidence },
  });

  return { score, lesson: lessonText };
}

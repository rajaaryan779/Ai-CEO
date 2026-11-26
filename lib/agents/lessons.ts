import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { generateJson } from "@/lib/agents/claude-cli";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { spendBlockedReason } from "@/lib/policy/budget";

const LessonsSchema = z.object({
  lessons: z.array(
    z.object({
      agent: z.string(),
      text: z.string(),
      confidence: z.number().min(0).max(1).catch(0.5),
    }),
  ),
});

const SHAPE =
  '{"lessons": [{"agent": one of the department ids, "text": string (one specific, actionable sentence), ' +
  '"confidence": number 0-1 (how strongly the results support it)}] (at most 6)}';

// One model call turns recent prediction-vs-result outcomes into lessons, instead of a
// template per task. Runs on demand (Knowledge page) so it costs one call per review.
export async function distillLessons() {
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) throw new Error("no business seeded");
  if (business.status === "paused") return { skipped: "agents are paused" };
  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) return { skipped: blocked };

  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [{ data: outcomes }, { data: existing }] = await Promise.all([
    supabase
      .from("outcomes")
      .select("expected_effect, actual_effect, score, created_at, tasks!inner(agent, description, objectives!inner(business_id))")
      .eq("tasks.objectives.business_id", business.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("lessons").select("agent, text, confidence, source").order("confidence", { ascending: false }).limit(20),
  ]);
  if ((outcomes ?? []).length < 2) return { skipped: "not enough results yet (need at least 2 scored tasks)" };

  const results = (outcomes ?? []).map((o) => {
    const task = o.tasks as unknown as { agent: string; description: string };
    const expected = o.expected_effect as { metric?: string; expected_delta?: number };
    const actual = o.actual_effect as { delta?: number };
    return {
      agent: task.agent,
      task: task.description.slice(0, 200),
      metric: expected.metric,
      predicted_change: expected.expected_delta,
      actual_change: actual.delta,
      accuracy_score: Number(o.score),
    };
  });

  const { lessons } = await generateJson(
    LessonsSchema,
    "You help an AI company's department agents learn from results. Each result compares a task's predicted " +
      "change in a metric with what actually happened (accuracy_score 1 = spot on, 0 = far off). Write short, " +
      "specific lessons a department agent can act on next time (which kinds of actions work, how much to trust " +
      "its own forecasts). Base every lesson on the results given; never invent results. Skip lessons that only " +
      "repeat an existing one; if an existing lesson is contradicted, write the corrected version. " +
      `Department ids: ${DEPARTMENT_IDS.join(", ")}. JSON shape: ${SHAPE}`,
    `RESULTS (last 30 days, newest first):\n${JSON.stringify(results, null, 2)}\n\n` +
      `EXISTING LESSONS:\n${JSON.stringify(existing ?? [], null, 2)}`,
    async (costUsd, usage) => {
      await supabase.from("events").insert({
        business_id: business.id,
        agent: "ceo",
        type: "llm_call",
        payload: { cost_usd: costUsd, ...usage, purpose: "distill_lessons" },
      });
    },
  );

  const valid = lessons
    .filter((l) => (DEPARTMENT_IDS as string[]).includes(l.agent) && l.text.trim())
    .slice(0, 6)
    .map((l) => ({ agent: l.agent, text: l.text.trim(), confidence: l.confidence, source: "distilled" }));
  if (valid.length) await supabase.from("lessons").insert(valid);

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "ceo",
    type: "lessons_distilled",
    payload: { from_results: results.length, lessons: valid.length },
  });
  return { written: valid.length };
}

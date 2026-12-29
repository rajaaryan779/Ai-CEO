import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { generateJsonForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { spendBlockedReason } from "@/lib/policy/budget";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { isMissingColumn, lessonsText, rankLessons } from "@/lib/agents/feedback";

const BOT_IDS = MARKETING_BOTS.map((b) => b.id);

// Lessons for one agent's prompt: this bot's first, then its department's, for this
// business (rows from before lessons were scoped have no business_id and still count).
// Works before 20261219000000_lessons_scope.sql is applied by falling back to the
// department-wide query.
export async function lessonsTextFor({
  businessId,
  agent,
  botId,
}: {
  businessId: string;
  agent: string;
  botId?: string | null;
}): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("lessons")
    .select("text, confidence, source, bot_id, business_id")
    .eq("agent", agent)
    .or(`business_id.eq.${businessId},business_id.is.null`)
    .order("confidence", { ascending: false })
    .limit(50);
  if (!error) return lessonsText(rankLessons(data ?? [], botId));
  const { data: old } = await supabase
    .from("lessons")
    .select("text, confidence, source")
    .eq("agent", agent)
    .order("confidence", { ascending: false })
    .limit(50);
  return lessonsText(rankLessons(old ?? [], null));
}

const LessonsSchema = z.object({
  lessons: z.array(
    z.object({
      agent: z.string(),
      text: z.string(),
      confidence: z.number().min(0).max(1).catch(0.5),
      bot_id: z.string().nullish().catch(null),
    }),
  ),
});

const SHAPE =
  '{"lessons": [{"agent": one of the department ids, "text": string (one specific, actionable sentence), ' +
  '"confidence": number 0-1 (how strongly the results support it), ' +
  '"bot_id": the marketing bot id when the lesson is about one bot only, else null}] (at most 6)}';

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
  // Every skip and failure leaves an event, so a review that did nothing is visible.
  const skip = async (reason: string) => {
    await supabase.from("events").insert({ business_id: business.id, agent: "ceo", type: "lessons_skipped", payload: { reason } });
    return { skipped: reason };
  };
  if (business.status === "paused") return skip("agents are paused");
  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) return skip(blocked);

  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const outcomesQuery = (cols: string) =>
    supabase
      .from("outcomes")
      .select(cols)
      .eq("tasks.objectives.business_id", business.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(40);
  const lessonsQuery = (scoped: boolean) => {
    const q = supabase.from("lessons").select("agent, text, confidence, source");
    return (scoped ? q.or(`business_id.eq.${business.id},business_id.is.null`) : q)
      .order("confidence", { ascending: false })
      .limit(20);
  };
  const outcomeCols = (taskCols: string) =>
    `expected_effect, actual_effect, score, created_at, tasks!inner(${taskCols}, objectives!inner(business_id))`;
  const [withBot, scopedExisting] = await Promise.all([
    outcomesQuery(outcomeCols("agent, description, bot_id")),
    lessonsQuery(true),
  ]);
  const outcomes = (
    isMissingColumn(withBot.error, ["bot_id"]) ? (await outcomesQuery(outcomeCols("agent, description"))).data : withBot.data
  ) as unknown as { expected_effect: unknown; actual_effect: unknown; score: unknown; tasks: unknown }[] | null;
  const existing = scopedExisting.error ? (await lessonsQuery(false)).data : scopedExisting.data;
  if ((outcomes ?? []).length < 2) return skip("not enough results yet (need at least 2 scored tasks)");

  const results = (outcomes ?? []).map((o) => {
    const task = o.tasks as unknown as { agent: string; description: string; bot_id?: string | null };
    const base = { agent: task.agent, bot_id: task.bot_id ?? null, task: task.description.slice(0, 200) };
    const expected = o.expected_effect as { kind?: string; tool?: string; metric?: string; expected_delta?: number };
    const actual = o.actual_effect as { delta?: number; simulated?: boolean; ok?: boolean; summary?: string };
    if (expected.kind === "tool_run")
      return { ...base, kind: "tool_run", tool: expected.tool, succeeded: actual.ok === true, summary: actual.summary };
    return {
      ...base,
      kind: "prediction",
      metric: expected.metric,
      predicted_change: expected.expected_delta,
      actual_change: actual.delta,
      // Older outcomes predate the flag; they were all simulated.
      simulated: actual.simulated !== false,
      accuracy_score: Number(o.score),
    };
  });

  const { lessons } = await generateJsonForAgent(
    await resolveAgentModelConfig(business.id, "ceo"),
    LessonsSchema,
    "You help an AI company's department agents learn from results. A \"prediction\" result compares a task's " +
      "predicted change in a metric with what happened (accuracy_score 1 = spot on, 0 = far off); when simulated is " +
      "true that change came from a simulator, not real data, so give lessons resting on it low confidence (at most " +
      "0.4) and say they are unverified. A \"tool_run\" result only says whether the tool succeeded. Write short, " +
      "specific lessons a department agent can act on next time (which kinds of actions work, how much to trust " +
      "its own forecasts). Base every lesson on the results given; never invent results. Skip lessons that only " +
      "repeat an existing one; if an existing lesson is contradicted, write the corrected version. " +
      `Department ids: ${DEPARTMENT_IDS.join(", ")}. Marketing bot ids: ${BOT_IDS.join(", ")}. JSON shape: ${SHAPE}`,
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
  ).catch(async (err: Error) => {
    await supabase.from("events").insert({
      business_id: business.id,
      agent: "ceo",
      type: "agent_error",
      payload: { ok: false, reason: err.message, purpose: "distill_lessons" },
    });
    throw err;
  });

  const picked = lessons.filter((l) => (DEPARTMENT_IDS as string[]).includes(l.agent) && l.text.trim()).slice(0, 6);
  const valid = picked.map((l) => ({ agent: l.agent, text: l.text.trim(), confidence: l.confidence, source: "distilled" }));
  if (valid.length) {
    const scoped = valid.map((l, i) => {
      const bot = picked[i].bot_id;
      return { ...l, business_id: business.id, bot_id: l.agent === "marketing" && bot && BOT_IDS.includes(bot) ? bot : null };
    });
    const { error } = await supabase.from("lessons").insert(scoped);
    if (isMissingColumn(error, ["business_id", "bot_id"])) await supabase.from("lessons").insert(valid);
  }

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "ceo",
    type: "lessons_distilled",
    payload: { from_results: results.length, lessons: valid.length },
  });
  return { written: valid.length };
}

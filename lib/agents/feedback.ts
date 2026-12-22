// Pure feedback-loop arithmetic (no I/O), so evaluator.check.mjs can test it with plain Node.

export type PredictedEffect = { metric: string; expected_delta: number };
export type KpiPoint = { value: number | string; ts: string };
export type LessonRow = {
  text: string;
  confidence: number | string;
  source?: string | null;
  bot_id?: string | null;
  business_id?: string | null;
};

export function asPredictedEffect(raw: unknown): PredictedEffect | null {
  const e = raw as Partial<PredictedEffect> | null;
  return e?.metric && typeof e.expected_delta === "number" ? { metric: e.metric, expected_delta: e.expected_delta } : null;
}

// 1 = landed on the prediction, 0 = off by more than the predicted size (+1).
export function predictionScore(expected: number, actual: number) {
  return Math.max(0, Math.min(1, 1 - Math.abs(actual - expected) / (Math.abs(expected) + 1)));
}

// Tasks without a prediction are scored on whether the tool did its job.
export function toolRunScore(result: unknown) {
  const r = result as { status?: unknown; ok?: unknown } | null;
  return r?.status === "ok" || r?.ok === true ? 1 : 0;
}

// Change in a metric across a task's window from real (non-simulated) points:
// the last value at/before `since` vs the latest value after it. Null if either side is missing.
export function realDelta(points: KpiPoint[], since: string) {
  const t0 = Date.parse(since);
  const sorted = [...points].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const before = sorted.filter((p) => Date.parse(p.ts) <= t0).at(-1);
  const after = sorted.filter((p) => Date.parse(p.ts) > t0).at(-1);
  if (!before || !after) return null;
  return Math.round((Number(after.value) - Number(before.value)) * 100) / 100;
}

// Templated lesson from one prediction-vs-actual score, or null if the score is unremarkable.
// Simulated results only echo the CEO's own prediction, so they are labelled and count half.
export function templatedLesson(agent: string, tool: string, metric: string, score: number, simulated: boolean) {
  let text: string;
  let confidence: number;
  if (score >= 0.75) {
    text = `${agent}'s ${tool} calls reliably land close to their predicted effect on ${metric} — trust similar estimates.`;
    confidence = score;
  } else if (score <= 0.35) {
    text = `${agent}'s ${tool} calls tend to land far from their predicted effect on ${metric} — treat predicted deltas for this tool as rough, discount by roughly half.`;
    confidence = 1 - score;
  } else return null;
  if (!simulated) return { text, confidence };
  return { text: `(simulated result, unverified) ${text}`, confidence: Math.round(confidence * 50) / 100 };
}

// This bot's lessons first, then department-wide ones; another bot's are left out.
// Within each, model-written/campaign before templated, then by confidence.
export function rankLessons(rows: LessonRow[], botId?: string | null, max = 3) {
  const tier = (l: LessonRow) => (botId && l.bot_id === botId ? 0 : 1);
  const templated = (l: LessonRow) => (l.source === "template" ? 1 : 0);
  return rows
    .filter((l) => !l.bot_id || l.bot_id === botId)
    .sort((a, b) => tier(a) - tier(b) || templated(a) - templated(b) || Number(b.confidence) - Number(a.confidence))
    .slice(0, max);
}

export function lessonsText(rows: LessonRow[]) {
  return rows.length ? rows.map((l) => `- ${l.text} (confidence ${l.confidence})`).join("\n") : "none yet";
}

// Supabase error from a column/table the hand-applied migration hasn't added yet.
export function isMissingColumn(err: { message?: string } | null | undefined, columns: string[]) {
  if (!err?.message) return false;
  return new RegExp(`${columns.join("|")}|schema cache`, "i").test(err.message);
}

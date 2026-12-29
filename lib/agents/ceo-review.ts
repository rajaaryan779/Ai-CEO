import { getSupabase } from "@/lib/supabase/server";
import { ReviewSchema } from "@/lib/agents/schemas";
import { generateJsonForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { decideReview, deliverableText, departmentLoads, reviewLockHolder, taskResultText } from "@/lib/agents/ceo-loop";
import { PLAN_GUIDE, TASK_SHAPE, insertPlanTasks } from "@/lib/agents/ceo";
import { companySituation } from "@/lib/agents/ceo-context";
import { spendBlockedReason } from "@/lib/policy/budget";
import { companyBrief, parseProfile } from "@/lib/company/profile";
import { teamBrief, teamFor } from "@/lib/team";
import { KPIS } from "@/lib/kpis/metrics";
import { DIRECT_OBJECTIVE_TEXT } from "@/lib/agents/direct-objective";

const REVIEW_SHAPE =
  '{"summary": string (2-3 plain sentences: what the departments delivered and what it means for the goal), ' +
  '"lagging": [{"area": string, "issue": string, "fix": string}] (0-4 places the goal is falling behind and what would fix each), ' +
  '"verdict": "complete"|"continue"|"ask_founder", ' +
  '"question": string (only for ask_founder: the one decision or thing you need from the founder), ' +
  `"tasks": [${TASK_SHAPE}] (1-3 next tasks, only for continue)}`;

const REVIEW_EVENTS = ["ceo_review_started", "ceo_review", "ceo_review_failed"];

// Real (never simulated) latest value of the goal's KPI, or null when there is none.
async function realKpi(businessId: string, metric: string): Promise<number | null> {
  const { data, error } = await getSupabase()
    .from("kpi_snapshots")
    .select("value")
    .eq("business_id", businessId)
    .eq("metric", metric)
    .neq("source", "simulated")
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();
  return error || !data ? null : Number(data.value);
}

// The end of the loop: once a goal's tasks have all ended, the CEO reads what each department
// reported and closes the goal, hands out the next round, or asks the founder. Returns the
// next round's task ids for the caller's workflow to run.
export async function reviewObjective(objectiveId: string, byFounder = false, founderNote = ""): Promise<string[]> {
  const supabase = getSupabase();
  const { data: objective } = await supabase.from("objectives").select("*, businesses(*)").eq("id", objectiveId).maybeSingle();
  // The standing buckets (follow-ups, direct delegations) are not goals to close.
  if (!objective || objective.status !== "active" || objective.kind !== "goal" || objective.text === DIRECT_OBJECTIVE_TEXT) return [];
  const business = objective.businesses as { id: string; name: string; type: string; goal: string; status: string; profile: unknown };
  if (business.status === "paused") return [];

  const { data: rows } = await supabase
    .from("tasks")
    // Only the result's text: a full result can hold a whole report.
    .select("id, agent, description, status, summary:result->>summary, reason:result->>reason, created_at")
    .eq("objective_id", objectiveId)
    .order("created_at", { ascending: false })
    .limit(40);
  const tasks = (rows ?? []).map(({ summary, reason, ...t }) => ({ ...t, result: { summary, reason } }));
  if (!tasks.length) return [];
  // Still working, or waiting on an approval or a person. The founder may review early,
  // but never while an agent is mid-task.
  if (tasks.some((t) => t.status === "running" || (!byFounder && !["done", "failed"].includes(t.status)))) return [];

  const log = (type: string, payload: Record<string, unknown>) =>
    supabase
      .from("events")
      .insert({ business_id: business.id, agent: "ceo", type, payload: { objective_id: objectiveId, ...payload } })
      .select("id")
      .single();
  const history = async () =>
    (
      await supabase
        .from("events")
        .select("id, type, payload, created_at")
        .eq("business_id", business.id)
        .in("type", REVIEW_EVENTS)
        .eq("payload->>objective_id", objectiveId)
        .order("created_at", { ascending: false })
        .limit(50)
    ).data ?? [];

  const { data: mine } = await log("ceo_review_started", founderNote ? { founder_note: founderNote } : {});
  const past = await history();
  if (!mine || reviewLockHolder(past, Date.now()) !== mine.id) return [];

  try {
    const blocked = await spendBlockedReason(business.id, "ceo");
    if (blocked) throw new Error(blocked);

    const kpi = KPIS.find((k) => k.metric === objective.target_metric);
    const current = kpi ? await realKpi(business.id, kpi.metric) : null;
    const target = Number(objective.target_value);
    const profile = parseProfile(business.profile);
    const [team, situation] = await Promise.all([teamFor(business.id), companySituation(business.id)]);
    const reviews = past.filter((e) => e.type === "ceo_review").map((e) => e.payload as { outcome?: string; summary?: string });

    // The full deliverables of the latest finished tasks only: one can be a whole report.
    const { data: delivered } = await supabase
      .from("tasks")
      .select("id, data:result->data")
      .in("id", tasks.filter((t) => t.status === "done").slice(0, 4).map((t) => t.id));
    const deliverables = new Map((delivered ?? []).map((d) => [d.id as string, deliverableText(d.data)]));

    // Kept on the start event, so later reviews of this goal still see what the founder said.
    const notes = past.map((e) => (e.payload as { founder_note?: string } | null)?.founder_note).filter(Boolean);

    const review = await generateJsonForAgent(
      await resolveAgentModelConfig(business.id, "ceo"),
      ReviewSchema,
      "You are the CEO of the company described in the prompt. Your departments have reported back on a goal. " +
        "Judge only from the results and deliverables below: never claim something was done that no result shows, and never invent numbers. " +
        "Find what is holding the goal back, then decide: 'complete' when the goal is achieved; 'continue' when a department " +
        "can do something useful next (do not repeat a task that succeeded; for a failed one, fix the cause or take another route); " +
        "'ask_founder' when it needs a decision, access or information only the founder has, or when failures are technical " +
        "(login, API key, AI model, quota) and more tasks would fail the same way. " +
        "When the founder has answered you, act on it: if they say a cause is fixed, continue with the failed work instead of asking again. " +
        `${PLAN_GUIDE} JSON shape: ${REVIEW_SHAPE}`,
      [
        companyBrief(business, profile.ok ? profile.profile : {}),
        `Goal: ${objective.text}`,
        kpi
          ? `Target: ${kpi.label} at ${target}. Latest real value: ${current ?? "no real data yet"}.`
          : "This goal has no tracked number; judge it by whether the work it asks for is done.",
        `Tasks and results, newest first:\n${tasks
          .map((t) => `- [${t.agent}] ${t.status}: ${t.description.slice(0, 300)}${taskResultText(t.result) ? `\n  Result: ${taskResultText(t.result, 600)}` : ""}${deliverables.get(t.id) ? `\n  Delivered:\n${deliverables.get(t.id)}` : ""}`)
          .join("\n")}`,
        ...(reviews.length ? [`Your earlier reviews of this goal, newest first:\n${reviews.slice(0, 3).map((r) => `- (${r.outcome}) ${r.summary}`).join("\n")}`] : []),
        ...(notes.length ? [`What the founder told you about this goal, newest first:\n${notes.slice(0, 5).map((n) => `- ${n}`).join("\n")}`] : []),
        `The rest of the company right now (background; judge this goal only by its own tasks above):\n${situation}`,
        `Team (people who can take human tasks):\n${teamBrief(team)}`,
      ].join("\n\n"),
      async (costUsd, usage) => {
        await log("llm_call", { cost_usd: costUsd, ...usage, purpose: "ceo_review" });
      },
    );

    const { outcome, note } = decideReview({
      verdict: review.verdict,
      measurable: Boolean(kpi),
      targetReached: current !== null && current >= target,
      doneCount: tasks.filter((t) => t.status === "done").length,
      nextTaskCount: review.tasks.length,
      priorRounds: reviews.filter((r) => r.outcome === "continue").length,
      byFounder,
    });

    const created = outcome === "continue" ? await insertPlanTasks(business.id, objectiveId, review.tasks, team) : [];
    if (outcome === "met") await supabase.from("objectives").update({ status: "met" }).eq("id", objectiveId);

    await supabase.from("decisions").insert({
      business_id: business.id,
      objective_id: objectiveId,
      agent: "ceo",
      decision:
        outcome === "met"
          ? `Closed "${objective.text}" as met`
          : outcome === "continue"
            ? `Continued "${objective.text}": ${created.length} more task${created.length === 1 ? "" : "s"}`
            : `Needs you on "${objective.text}"`,
      rationale: review.summary,
    });
    await log("ceo_review", {
      outcome,
      summary: review.summary,
      lagging: review.lagging,
      question: outcome === "ask_founder" ? [note, review.question].filter(Boolean).join(" ") || null : null,
      departments: departmentLoads(tasks),
      kpi: kpi ? { metric: kpi.metric, current, target } : null,
      task_ids: created.map((t) => t.id),
    });
    return created.map((t) => t.id as string);
  } catch (err) {
    await log("ceo_review_failed", { reason: (err as Error).message.slice(0, 500) });
    return [];
  }
}

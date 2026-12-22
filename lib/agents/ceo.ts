import { getSupabase } from "@/lib/supabase/server";
import { PlanSchema } from "@/lib/agents/schemas";
import { generateJson } from "@/lib/agents/claude-cli";
import { spendBlockedReason } from "@/lib/policy/budget";
import { companyBrief, parseProfile } from "@/lib/company/profile";
import { DEPARTMENT_IDS, departmentDef } from "@/lib/agents/registry";
import { intelligenceBrief } from "@/lib/knowledge/search";
import { retrieveKnowledge } from "@/lib/knowledge/retrieve";
import { knowledgePack } from "@/lib/knowledge/cag";
import { findMember, teamBrief, teamFor } from "@/lib/team";
import { announceHumanTask } from "@/lib/agents/human";
import { campaignBrief } from "@/lib/campaigns/math";
import { MARKETING_BOTS } from "@/lib/marketing/bots";

const DEPARTMENT_LIST = DEPARTMENT_IDS.map((id) => `'${id}' (${departmentDef(id).summary})`).join(", ");

const PLAN_SHAPE =
  `{"tasks": [{"agent": ${[...DEPARTMENT_IDS, "human"].map((id) => `"${id}"`).join("|")}, ` +
  '"assignee": string (only when agent is "human": the team member\'s name), ' +
  `"bot_id": ${MARKETING_BOTS.filter((b) => b.defaultTools.length).map((b) => `"${b.id}"`).join("|")} (only when agent is "marketing": the specialist bot), "description": string, ` +
  '"priority": "low"|"medium"|"high", ' +
  '"predicted_effect": {"metric": string, "expected_delta": number, "window_hours": number, "confidence": number (0-1)}}], ' +
  '"rationale": string (2-3 sentences: why this plan beats the alternatives), ' +
  '"alternatives": [{"option": string, "why_not": string}] (1-3 approaches you considered and rejected)} ' +
  "(1 to 5 tasks)";

// Flow A (STEVE_PLAN.md 2.3): objective -> structured plan -> queued tasks.
export async function planForObjective(objectiveId: string) {
  const supabase = getSupabase();

  const { data: objective, error: objectiveError } = await supabase
    .from("objectives")
    .select("*, businesses(*)")
    .eq("id", objectiveId)
    .single();
  if (objectiveError || !objective) throw new Error("objective not found");

  const business = objective.businesses as {
    id: string;
    name: string;
    type: string;
    goal: string;
    status: string;
    profile: unknown;
  };

  if (business.status === "paused") {
    throw new Error("business is paused — resume it from the dashboard before planning");
  }

  const blocked = await spendBlockedReason(business.id, "ceo");
  if (blocked) throw new Error(blocked);

  const { data: snapshots } = await supabase
    .from("kpi_snapshots")
    .select("metric, value, ts")
    .eq("business_id", business.id)
    .order("ts", { ascending: false })
    .limit(50);

  const latestByMetric = new Map<string, number>();
  for (const row of snapshots ?? []) {
    if (!latestByMetric.has(row.metric)) latestByMetric.set(row.metric, Number(row.value));
  }

  // This business's lessons (unscoped older rows still count); the unfiltered query
  // covers a DB without 20261219000000_lessons_scope.sql.
  const lessonsQuery = (scoped: boolean) => {
    const q = supabase.from("lessons").select("agent, text, confidence");
    return (scoped ? q.or(`business_id.eq.${business.id},business_id.is.null`) : q)
      .order("source", { ascending: true })
      .order("confidence", { ascending: false })
      .limit(5);
  };
  const scopedLessons = await lessonsQuery(true);
  const lessons = scopedLessons.error ? (await lessonsQuery(false)).data : scopedLessons.data;

  const profile = parseProfile(business.profile);
  const companyText = companyBrief(business, profile.ok ? profile.profile : {});

  const team = await teamFor(business.id);
  const { data: campaign } = objective.campaign_id
    ? await supabase.from("campaigns").select("*").eq("id", objective.campaign_id).maybeSingle()
    : { data: null };
  const [retrieved, pack, intelText, { data: deptReports }] = await Promise.all([
    retrieveKnowledge({ businessId: business.id, agentKey: "ceo", query: objective.text }),
    knowledgePack({ businessId: business.id, agentKey: "ceo" }),
    intelligenceBrief(business.id),
    supabase
      .from("events")
      .select("agent, payload, created_at")
      .eq("business_id", business.id)
      .eq("type", "department_report_to_ceo")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const ceoKnowledgeUpdates = (deptReports ?? [])
    .map((r) => {
      const p = r.payload as { from_department?: string; bot_id?: string; summary?: string } | null;
      return `- [${p?.from_department ?? r.agent}/${p?.bot_id ?? "head"}] ${p?.summary ?? "completed task"}`;
    })
    .join("\n");
  if (retrieved.chunks.length) {
    await supabase.from("events").insert({
      business_id: business.id,
      agent: "ceo",
      type: "knowledge_used",
      payload: { objective_id: objectiveId, documents: [...new Set(retrieved.chunks.map((c) => c.title))] },
    });
  }

  const plan = await generateJson(
    PlanSchema,
    "You are the CEO of the company described in the prompt. You never act directly — you only " +
      "turn an objective into a short plan of concrete tasks for department agents. " +
      "Fit every task to this company's product, customers and pricing, never cross its red lines, " +
      "and keep any spend proportional to its monthly burn and runway. " +
      `These departments exist: ${DEPARTMENT_LIST}. ` +
      "Assign each task to whichever department fits it best; use only the departments the objective " +
      `actually needs. For a marketing task also pick the specialist bot_id: ${MARKETING_BOTS.filter((b) => b.defaultTools.length).map((b) => `'${b.id}' (${b.roleSummary})`).join(", ")}. ` +
      "Competitor, market and customer research goes to 'intel'. " +
      "Use agent \"human\" with a team member's name as assignee only for work that needs a " +
      "person: signing, paying, hiring decisions, calls or meetings, or anything no department's tools can do. " +
      "Keep each task to one " +
      "concrete action, with specific numbers (e.g. a dollar amount) when relevant. Explain why you chose " +
      `this plan and which approaches you rejected, for the founder's decision log. JSON shape: ${PLAN_SHAPE}` +
      (pack ? `\n\n${pack}` : ""),
    [
      companyText,
      `Objective: ${objective.text} (target: ${objective.target_metric} -> ${objective.target_value})`,
      ...(campaign ? [campaignBrief(campaign)] : []),
      `Current KPIs: ${JSON.stringify(Object.fromEntries(latestByMetric))}`,
      `Lessons so far: ${lessons?.length ? JSON.stringify(lessons) : "none yet"}`,
      `Relevant company documents (follow them when they apply; cite as [n]):\n${retrieved.contextText || "No matching company documents."}`,
      ...(intelText ? [intelText] : []),
      ...(ceoKnowledgeUpdates ? [`Recent department reports to AI CEO:\n${ceoKnowledgeUpdates}`] : []),
      `Team (people who can take human tasks):\n${teamBrief(team)}`,
    ].join("\n"),
    async (costUsd, usage) => {
      await supabase.from("events").insert({
        business_id: business.id,
        agent: "ceo",
        type: "llm_call",
        payload: { cost_usd: costUsd, ...usage, purpose: "plan", objective_id: objectiveId },
      });
    },
  );

  let { data: insertedTasks, error: insertError } = await supabase
    .from("tasks")
    .insert(
      plan.tasks.map((t) => ({
        objective_id: objectiveId,
        agent: t.agent,
        assignee_id: t.agent === "human" ? (findMember(team, t.assignee)?.id ?? null) : null,
        description: t.description,
        bot_id: t.agent === "marketing" ? (t.bot_id ?? null) : null,
        priority: t.priority ?? "medium",
        delegated_by: "ceo",
        status: "queued",
        predicted_effect: t.predicted_effect,
      })),
    )
    .select();
  if (insertError && /priority|delegated_by|schema cache/i.test(insertError.message)) {
    const retry = await supabase
      .from("tasks")
      .insert(
        plan.tasks.map((t) => ({
          objective_id: objectiveId,
          agent: t.agent,
          assignee_id: t.agent === "human" ? (findMember(team, t.assignee)?.id ?? null) : null,
          description: t.description,
          status: "queued",
          predicted_effect: t.predicted_effect,
        })),
      )
      .select();
    insertedTasks = retry.data;
    insertError = retry.error;
  }
  if (insertError) throw insertError;
  const createdTasks = insertedTasks ?? [];

  for (const t of createdTasks.filter((x) => x.agent === "human")) {
    await announceHumanTask(business.id, t, team.find((m) => m.id === t.assignee_id) ?? null, "ceo");
  }

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "ceo",
    type: "plan_created",
    payload: { objective_id: objectiveId, task_count: plan.tasks.length },
  });

  const { count: earlierPlans } = await supabase
    .from("decisions")
    .select("id", { count: "exact", head: true })
    .eq("objective_id", objectiveId);
  const departments = [...new Set(plan.tasks.map((t) => t.agent))].join(", ");
  await supabase.from("decisions").insert({
    business_id: business.id,
    objective_id: objectiveId,
    agent: "ceo",
    decision: `${earlierPlans ? "Replanned" : "Planned"} "${objective.text}": ${plan.tasks.length} task${
      plan.tasks.length === 1 ? "" : "s"
    } for ${departments}`,
    rationale: plan.rationale,
    alternatives: plan.alternatives.slice(0, 3),
    review_at: objective.deadline ?? new Date(Date.now() + 7 * 864e5).toISOString(),
  });

  return createdTasks;
}

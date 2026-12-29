import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { generateJson } from "@/lib/agents/claude-cli";
import { planForObjective } from "@/lib/agents/ceo";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { spendBlockedReason } from "@/lib/policy/budget";
import { KPIS } from "@/lib/kpis/metrics";
import { notify } from "@/lib/notify";
import { belowFloor, campaignBrief, HIT_PCT, midpoint, progressPct } from "@/lib/campaigns/math";

// The campaign flow from docs/departments/marketing.md §5:
// draft -> founder approves -> goal the CEO plans -> mid-point check -> readout.

const text = (max: number) => z.string({ error: "required" }).trim().min(1, { error: "required" }).max(max);

export const BriefSchema = z.object({
  name: text(120),
  goal: text(500),
  audience: text(300),
  // §4 rule: a brief that can't name a segment and a pillar doesn't get made.
  segment: text(120),
  pillar: text(120),
  message: text(300),
  channels: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  offer: z.string().trim().max(200).optional(),
  budget_usd: z.coerce.number().min(0).max(1_000_000),
  tier: z.coerce.number().int().min(1).max(3).default(2),
  target_metric: z.enum(KPIS.map((k) => k.metric) as [string, ...string[]]),
  target_value: z.coerce.number(),
  no_result_value: z.coerce.number().optional(),
  end_date: z.string().refine((s) => Date.parse(s) > Date.now(), { error: "end date must be in the future" }),
});

export class CampaignError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function firstBusiness() {
  const { data } = await getSupabase()
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!data) throw new CampaignError(400, "no business seeded");
  return data;
}

async function event(businessId: string, type: string, payload: Record<string, unknown>) {
  await getSupabase().from("events").insert({ business_id: businessId, agent: "marketing", type, payload });
}

export async function latestKpi(businessId: string, metric: string): Promise<number | null> {
  const { data } = await getSupabase()
    .from("kpi_snapshots")
    .select("value")
    .eq("business_id", businessId)
    .eq("metric", metric)
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? Number(data.value) : null;
}

export async function createCampaign(input: unknown, createdBy = "founder") {
  const parsed = BriefSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new CampaignError(400, `${issue.path.join(".") || "brief"}: ${issue.message}`);
  }
  const business = await firstBusiness();
  const brief = parsed.data;
  const { data, error } = await getSupabase()
    .from("campaigns")
    .insert({ ...brief, end_date: new Date(brief.end_date).toISOString(), business_id: business.id, created_by: createdBy })
    .select()
    .single();
  if (error) throw new CampaignError(500, error.message);
  await event(business.id, "campaign_drafted", { campaign_id: data.id, name: data.name });
  return data;
}

// Founder approval: capture the baseline, turn the brief into a goal and have the CEO plan it.
export async function approveCampaign(id: string) {
  const supabase = getSupabase();
  const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) throw new CampaignError(404, "campaign not found");
  if (c.status !== "draft") throw new CampaignError(409, `campaign is ${c.status}, not a draft`);

  const { data: business } = await supabase.from("businesses").select("id, status").eq("id", c.business_id).single();
  if (business?.status === "paused") throw new CampaignError(400, "business is paused; resume it before approving");
  const blocked = await spendBlockedReason(c.business_id, "ceo");
  if (blocked) throw new CampaignError(400, blocked);

  const baseline = await latestKpi(c.business_id, c.target_metric);
  // Conditional update: two clicks can't both approve (and plan) the same campaign.
  const { data: approved } = await supabase
    .from("campaigns")
    .update({ status: "approved", approved_at: new Date().toISOString(), baseline_value: baseline })
    .eq("id", id)
    .eq("status", "draft")
    .select()
    .maybeSingle();
  if (!approved) throw new CampaignError(409, "campaign was already approved");

  const { data: objective, error } = await supabase
    .from("objectives")
    .insert({
      business_id: c.business_id,
      text: `Campaign "${c.name}": ${c.goal}`,
      target_metric: c.target_metric,
      target_value: c.target_value,
      deadline: c.end_date,
      campaign_id: id,
    })
    .select()
    .single();
  if (error) throw new CampaignError(500, error.message);

  try {
    const tasks = (await planForObjective(objective.id)) ?? [];
    await event(c.business_id, "campaign_approved", { campaign_id: id, name: c.name, baseline, task_count: tasks.length });
    return { campaign: approved, objective, tasks };
  } catch (err) {
    // No half-started campaign: put it back to draft so the founder can retry.
    await supabase.from("objectives").delete().eq("id", objective.id);
    await supabase.from("campaigns").update({ status: "draft", approved_at: null, baseline_value: null }).eq("id", id);
    throw new CampaignError(400, (err as Error).message);
  }
}

export async function cancelCampaign(id: string) {
  const supabase = getSupabase();
  const { data: c } = await supabase
    .from("campaigns")
    .update({ status: "cancelled" })
    .eq("id", id)
    .in("status", ["draft", "approved"])
    .select()
    .maybeSingle();
  if (!c) {
    const { data: exists } = await supabase.from("campaigns").select("id").eq("id", id).maybeSingle();
    if (!exists) throw new CampaignError(404, "campaign not found");
    throw new CampaignError(409, "only a draft or running campaign can be cancelled");
  }

  const { data: objectives } = await supabase.from("objectives").select("id").eq("campaign_id", id);
  const ids = (objectives ?? []).map((o) => o.id);
  if (ids.length) {
    await supabase.from("objectives").update({ status: "cancelled" }).in("id", ids);
    // Queued work stops here; runDeptTask only runs queued tasks.
    await supabase
      .from("tasks")
      .update({ status: "failed", result: { summary: "campaign cancelled" } })
      .in("objective_id", ids)
      .eq("status", "queued");
  }
  await event(c.business_id, "campaign_cancelled", { campaign_id: id, name: c.name });
  return c;
}

// When the workflow should wake: halfway, then at the end. Null when not running.
export async function campaignTimes(id: string) {
  const { data: c } = await getSupabase().from("campaigns").select("status, approved_at, end_date").eq("id", id).maybeSingle();
  if (!c || c.status !== "approved" || !c.approved_at) return null;
  const end = new Date(c.end_date);
  return { mid: midpoint(new Date(c.approved_at), end), end };
}

export async function campaignMidpoint(id: string) {
  const { data: c } = await getSupabase().from("campaigns").select("*").eq("id", id).maybeSingle();
  if (!c || c.status !== "approved") return;
  const current = await latestKpi(c.business_id, c.target_metric);
  if (current === null) return;
  const baseline = c.baseline_value === null ? null : Number(c.baseline_value);
  const facts = {
    campaign_id: id,
    name: c.name,
    metric: c.target_metric,
    baseline,
    current,
    target: Number(c.target_value),
    floor: c.no_result_value === null ? null : Number(c.no_result_value),
    progress_pct: progressPct(baseline, current, Number(c.target_value)),
  };
  if (facts.floor !== null && belowFloor(current, facts.floor, baseline, facts.target)) {
    // ponytail: event + alert only; the full pitch (options, recommendation) arrives with the weekly review report.
    await event(c.business_id, "campaign_off_track", facts);
    await notify({
      type: "campaign_off_track",
      title: `Campaign "${c.name}" is off track at the halfway point`,
      detail: `${c.target_metric} is ${current} against a no-result floor of ${facts.floor} (baseline ${baseline}, target ${facts.target}).`,
    });
  } else {
    await event(c.business_id, "campaign_midpoint", facts);
  }
}

const LearningsSchema = z.object({
  learnings: z
    .array(
      z.object({
        agent: z.enum(DEPARTMENT_IDS as unknown as [string, ...string[]]).catch("marketing"),
        text: z.string().min(1).max(400),
      }),
    )
    .max(3)
    .catch([]),
});

// Readout at end_date: every number is computed here; the model only writes learnings.
export async function campaignReadout(id: string) {
  const supabase = getSupabase();
  const { data: c } = await supabase.from("campaigns").select("*").eq("id", id).maybeSingle();
  if (!c || c.status !== "approved") return null;

  const { data: objectives } = await supabase.from("objectives").select("id").eq("campaign_id", id);
  const objectiveIds = (objectives ?? []).map((o) => o.id);
  const { data: tasks } = objectiveIds.length
    ? await supabase.from("tasks").select("id, agent, status").in("objective_id", objectiveIds)
    : { data: [] };
  const taskIds = (tasks ?? []).map((t) => t.id);

  const [{ data: results }, { data: taskCalls }, { data: planCalls }] = await Promise.all([
    taskIds.length
      ? supabase.from("events").select("payload").eq("type", "tool_result").in("task_id", taskIds)
      : Promise.resolve({ data: [] }),
    taskIds.length
      ? supabase.from("events").select("payload").eq("type", "llm_call").in("task_id", taskIds)
      : Promise.resolve({ data: [] }),
    objectiveIds.length
      ? supabase.from("events").select("payload").eq("type", "llm_call").in("payload->>objective_id", objectiveIds)
      : Promise.resolve({ data: [] }),
  ]);
  const sum = (rows: { payload: unknown }[] | null, pick: (p: Record<string, unknown>) => unknown) =>
    (rows ?? []).reduce((s, r) => s + (Number(pick((r.payload ?? {}) as Record<string, unknown>)) || 0), 0);
  const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

  const target = Number(c.target_value);
  const baseline = c.baseline_value === null ? null : Number(c.baseline_value);
  const final = await latestKpi(c.business_id, c.target_metric);
  const progress = progressPct(baseline, final, target);
  const count = (s: string) => (tasks ?? []).filter((t) => t.status === s).length;
  const facts = {
    metric: c.target_metric,
    baseline,
    final,
    change: baseline !== null && final !== null ? round(final - baseline) : null,
    target,
    progress_pct: progress,
    hit: progress !== null && progress >= HIT_PCT,
    budget_usd: Number(c.budget_usd),
    tool_spend_usd: round(sum(results, (p) => (p.data as Record<string, unknown> | undefined)?.amount_usd)),
    model_cost_usd: round(sum(taskCalls, (p) => p.cost_usd) + sum(planCalls, (p) => p.cost_usd), 4),
    tasks: { total: taskIds.length, done: count("done"), failed: count("failed"), waiting: count("needs_approval"), queued: count("queued") },
    departments: [...new Set((tasks ?? []).map((t) => t.agent))],
  };

  let learnings: { agent: string; text: string }[] = [];
  let note: string | null = null;
  const { data: business } = await supabase.from("businesses").select("status").eq("id", c.business_id).single();
  const blocked = business?.status === "paused" ? "agents are paused" : await spendBlockedReason(c.business_id, "marketing");
  if (blocked) {
    note = `No learnings written: ${blocked}`;
  } else {
    try {
      ({ learnings } = await generateJson(
        LearningsSchema,
        "You review a finished marketing campaign. Write 1 to 3 short, specific learnings the departments " +
          "involved can act on next time. Use only the facts given; never invent numbers. If the data is too " +
          "thin to learn from, say so in one learning. Each learning names the department it is for. " +
          `Department ids: ${DEPARTMENT_IDS.join(", ")}. JSON shape: {"learnings": [{"agent": string, "text": string}]}`,
        `${campaignBrief(c)}\n\nFACTS (computed from the database):\n${JSON.stringify(facts, null, 2)}`,
        async (costUsd, usage) => {
          await supabase.from("events").insert({
            business_id: c.business_id,
            agent: "marketing",
            type: "llm_call",
            payload: { cost_usd: costUsd, ...usage, purpose: "campaign_readout", campaign_id: id },
          });
        },
      ));
    } catch (err) {
      note = `No learnings written: ${(err as Error).message}`;
    }
  }

  if (learnings.length) {
    await supabase
      .from("lessons")
      .insert(learnings.map((l) => ({ agent: l.agent, text: l.text, confidence: 0.6, source: "campaign" })));
  }

  const { data: done } = await supabase
    .from("campaigns")
    .update({ status: "completed", readout: { facts, learnings, note, at: new Date().toISOString() } })
    .eq("id", id)
    .eq("status", "approved")
    .select()
    .maybeSingle();
  if (!done) return null;

  if (objectiveIds.length && progress !== null) {
    await supabase
      .from("objectives")
      .update({ status: facts.hit ? "met" : "missed" })
      .in("id", objectiveIds)
      .eq("status", "active");
  }
  await event(c.business_id, "campaign_completed", { campaign_id: id, name: c.name, ...facts });
  await notify({
    type: "campaign_completed",
    title: `Campaign "${c.name}" ${facts.hit ? "hit its target" : "missed its target"}`,
    detail: `${c.target_metric}: ${baseline ?? "no baseline"} -> ${final ?? "no data"} (target ${target}, ${progress ?? "?"}% of the way).`,
  });
  return done;
}

import { getSupabase } from "@/lib/supabase/server";
import { generateJsonForAgent, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { ReportSchema } from "@/lib/agents/schemas";
import { companyBrief, parseProfile, runwayMonths, type Profile } from "@/lib/company/profile";
import { budgetsFor, spendBlockedReason, todaySpendUsd, ALL_AGENTS, DAILY_COST_CAP_USD } from "@/lib/policy/budget";
import { KPIS } from "@/lib/kpis/metrics";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { notify } from "@/lib/notify";
import { marketingReviewFacts } from "@/lib/marketing/review";
import { HIT_PCT, progressPct } from "@/lib/campaigns/math";

export const EXECUTIVE_ORDER = ["cfo", "coo", "chief_of_staff"] as const;
export type ExecutiveId = (typeof EXECUTIVE_ORDER)[number];
// Reviewers write reports the same way; Marketing's weekly review is the first that is not an executive.
export type ReviewerId = ExecutiveId | "marketing";

type Business = { id: string; name: string; type: string; goal: string; status: string; profile: unknown };
type Facts = Record<string, unknown>;

const HOUR = 36e5;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;
const clip = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function profileOf(business: Business): Profile {
  const parsed = parseProfile(business.profile);
  return parsed.ok ? parsed.profile : {};
}

// The value of a metric at or before a moment, from rows sorted newest first.
const valueAt = (rows: { value: number; ts: string }[], msAgo: number) => {
  const row = rows.find((r) => Date.parse(r.ts) <= Date.now() - msAgo);
  return row ? Number(row.value) : null;
};

async function financeFacts(business: Business): Promise<Facts> {
  const supabase = getSupabase();
  const profile = profileOf(business);
  const [{ data: revenueRows }, { data: llmCalls }, { data: toolResults }, spentToday, budgets] = await Promise.all([
    supabase
      .from("kpi_snapshots")
      .select("value, ts, source")
      .eq("business_id", business.id)
      .eq("metric", "revenue_booked_usd")
      .gte("ts", ago(31 * DAY))
      .order("ts", { ascending: false }),
    supabase
      .from("events")
      .select("agent, payload")
      .eq("business_id", business.id)
      .eq("type", "llm_call")
      .gte("created_at", ago(7 * DAY)),
    supabase
      .from("events")
      .select("payload")
      .eq("business_id", business.id)
      .eq("type", "tool_result")
      .gte("created_at", ago(30 * DAY)),
    todaySpendUsd(),
    budgetsFor(business.id),
  ]);
  const dailyCap = budgets.find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;

  const revenue = revenueRows ?? [];
  const latestRevenue = revenue[0] ? Number(revenue[0].value) : null;
  // Sum exact costs first and round once at the end: rounding each step drifts by cents.
  const exactByAgent: Record<string, number> = {};
  for (const e of llmCalls ?? []) {
    const agent = e.agent ?? "unknown";
    exactByAgent[agent] = (exactByAgent[agent] ?? 0) + Number((e.payload as { cost_usd?: number }).cost_usd ?? 0);
  }
  const byAgent = Object.fromEntries(Object.entries(exactByAgent).map(([agent, usd]) => [agent, round(usd)]));
  const weekTotal = Object.values(exactByAgent).reduce((a, b) => a + b, 0);
  const discounts = (toolResults ?? [])
    .map((e) => Number((e.payload as { data?: { amount_usd?: unknown } }).data?.amount_usd))
    .filter((n) => Number.isFinite(n) && n > 0);
  const runway = runwayMonths(profile);

  return {
    cash_usd: profile.cash_usd ?? null,
    monthly_burn_usd: profile.monthly_burn_usd ?? null,
    runway_months: runway === null ? null : round(runway, 1),
    revenue_booked_30_days: {
      latest: latestRevenue,
      data_source: revenue[0]?.source ?? null,
      seven_days_ago: valueAt(revenue, 7 * DAY),
      thirty_days_ago: valueAt(revenue, 30 * DAY),
      covers_pct_of_monthly_burn:
        latestRevenue !== null && profile.monthly_burn_usd ? round((latestRevenue / profile.monthly_burn_usd) * 100, 1) : null,
    },
    model_spend_usd: {
      today: round(spentToday),
      daily_cap_all_agents: dailyCap,
      daily_budgets_per_agent: Object.fromEntries(
        budgets.filter((b) => b.agent !== ALL_AGENTS).map((b) => [b.agent, b.daily_usd]),
      ),
      last_7_days: round(weekTotal),
      last_7_days_by_agent: byAgent,
    },
    discounts_last_30_days: { count: discounts.length, total_usd: round(discounts.reduce((a, b) => a + b, 0)) },
  };
}

type TaskRow = { agent: string; status: string; description: string; result: unknown; created_at: string };

async function opsFacts(business: Business): Promise<Facts> {
  const supabase = getSupabase();
  const [{ data: recent }, { data: open }] = await Promise.all([
    supabase
      .from("tasks")
      .select("agent, status, description, result, created_at, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id)
      .gte("created_at", ago(7 * DAY)),
    supabase
      .from("tasks")
      .select("agent, status, description, result, created_at, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id)
      .in("status", ["queued", "running", "needs_approval"]),
  ]);
  const tasks = (recent ?? []) as TaskRow[];

  const byStatus: Record<string, number> = {};
  const departments: Record<string, { total: number; done: number; failed: number; success_rate_pct: number | null }> = {};
  for (const t of tasks) {
    byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
    const d = (departments[t.agent] ??= { total: 0, done: 0, failed: 0, success_rate_pct: null });
    d.total++;
    if (t.status === "done") d.done++;
    if (t.status === "failed") d.failed++;
  }
  for (const d of Object.values(departments)) {
    d.success_rate_pct = d.done + d.failed ? round((d.done / (d.done + d.failed)) * 100, 0) : null;
  }

  // ponytail: task age is measured from created_at (no started_at column yet), so
  // "running too long" is an upper bound. Add status timestamps if it misfires.
  const limits: Record<string, number> = { queued: HOUR, running: HOUR / 2, needs_approval: DAY };
  const stuck = ((open ?? []) as TaskRow[])
    .map((t) => ({ ...t, ageMs: Date.now() - Date.parse(t.created_at) }))
    .filter((t) => t.ageMs > limits[t.status])
    .map((t) => ({ agent: t.agent, status: t.status, description: clip(t.description), age_hours: round(t.ageMs / HOUR, 1) }));

  return {
    agents_paused: business.status === "paused",
    tasks_last_7_days: { total: tasks.length, by_status: byStatus },
    departments_last_7_days: departments,
    failed_tasks_last_7_days: tasks
      .filter((t) => t.status === "failed")
      .slice(0, 10)
      .map((t) => ({
        agent: t.agent,
        description: clip(t.description),
        reason: clip(String((t.result as { reason?: unknown } | null)?.reason ?? "unknown")),
      })),
    stuck_tasks: stuck,
    stuck_thresholds: "queued over 1 hour, running over 30 minutes, awaiting approval over 24 hours",
  };
}

async function briefFacts(business: Business): Promise<Facts> {
  const supabase = getSupabase();
  const [{ data: events }, { data: tasks }, { data: approvals }, { data: kpiRows }, { data: objectives }, { data: reports }] =
    await Promise.all([
      supabase.from("events").select("type").eq("business_id", business.id).gte("created_at", ago(DAY)),
      supabase
        .from("tasks")
        .select("agent, status, description, objectives!inner(business_id)")
        .eq("objectives.business_id", business.id)
        .gte("created_at", ago(DAY)),
      supabase
        .from("tasks")
        .select("agent, description, objectives!inner(business_id)")
        .eq("objectives.business_id", business.id)
        .eq("status", "needs_approval"),
      supabase
        .from("kpi_snapshots")
        .select("metric, value, ts, source")
        .eq("business_id", business.id)
        .gte("ts", ago(3 * DAY))
        .order("ts", { ascending: false }),
      supabase
        .from("objectives")
        .select("text, target_metric, target_value, deadline")
        .eq("business_id", business.id)
        .eq("kind", "goal")
        .eq("status", "active"),
      supabase
        .from("reports")
        .select("agent, headline, body, created_at")
        .eq("business_id", business.id)
        .in("agent", ["cfo", "coo"])
        .gte("created_at", ago(2 * DAY))
        .order("created_at", { ascending: false }),
    ]);

  const eventCounts: Record<string, number> = {};
  for (const e of events ?? []) eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;

  const latest = (metric: string) => (kpiRows ?? []).filter((r) => r.metric === metric);
  const kpiMoves = KPIS.map(({ metric, label }) => {
    const rows = latest(metric);
    return {
      metric: label,
      now: rows[0] ? Number(rows[0].value) : null,
      about_24h_ago: valueAt(rows, DAY),
      data_source: rows[0]?.source ?? null,
    };
  });

  const executiveReports = ["cfo", "coo"].map((agent) => {
    const r = (reports ?? []).find((x) => x.agent === agent);
    if (!r) return { agent, latest: "no review in the last 2 days" };
    const findings = ((r.body as { findings?: { title: string; severity: string }[] }).findings ?? []).slice(0, 3);
    return { agent, headline: r.headline, top_findings: findings.map((f) => `${f.severity}: ${f.title}`) };
  });

  return {
    window: "last 24 hours",
    activity_by_event_type: eventCounts,
    tasks_created: (tasks ?? []).map((t) => ({ agent: t.agent, status: t.status, description: clip(t.description) })),
    approvals_waiting_on_founder: (approvals ?? []).map((t) => ({ agent: t.agent, description: clip(t.description) })),
    kpi_moves: kpiMoves,
    active_objectives: (objectives ?? []).map((o) => ({
      objective: o.text,
      target: `${o.target_metric} -> ${o.target_value}`,
      current: latest(o.target_metric)[0] ? Number(latest(o.target_metric)[0].value) : null,
      deadline: o.deadline,
    })),
    executive_reports: executiveReports,
  };
}


// Marketing's weekly review: campaigns, content, the publish gate, publishing and the audience.
async function marketingFacts(business: Business): Promise<Facts> {
  const supabase = getSupabase();
  const since = ago(120 * DAY);
  const [campaigns, content, events, subscribers, suppressions, tasks, messaging, snapshots] = await Promise.all([
    supabase.from("campaigns").select("name, status, end_date, target_metric, target_value, baseline_value, readout").eq("business_id", business.id),
    supabase.from("content_items").select("kind, channel, status, created_at, published_at").eq("business_id", business.id).gte("created_at", since),
    supabase
      .from("events")
      .select("type, payload, created_at")
      .eq("business_id", business.id)
      .in("type", ["publish_gate", "publish_attempt"])
      .gte("created_at", ago(7 * DAY)),
    supabase.from("email_subscribers").select("id", { count: "exact", head: true }).eq("business_id", business.id),
    supabase.from("email_suppressions").select("reason, created_at").eq("business_id", business.id),
    supabase
      .from("tasks")
      .select("status, created_at, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id)
      .eq("agent", "marketing")
      .gte("created_at", ago(7 * DAY)),
    supabase
      .from("documents")
      .select("updated_at")
      .eq("business_id", business.id)
      .eq("kind", "messaging")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("kpi_snapshots").select("metric, value, ts").eq("business_id", business.id).order("ts", { ascending: false }).limit(300),
  ]);
  const latest = new Map<string, number>();
  for (const s of snapshots.data ?? []) if (!latest.has(s.metric)) latest.set(s.metric, Number(s.value));
  const evs = events.data ?? [];

  return marketingReviewFacts({
    now: new Date(),
    campaigns: (campaigns.data ?? []).map((c) => {
      const readout = c.readout as { facts?: { progress_pct: number | null; hit: boolean } } | null;
      const baseline = c.baseline_value === null ? null : Number(c.baseline_value);
      const progress = readout?.facts?.progress_pct ?? progressPct(baseline, latest.get(c.target_metric) ?? null, Number(c.target_value));
      return {
        name: c.name,
        status: c.status,
        end_date: c.end_date,
        progress_pct: progress,
        hit: c.status === "completed" ? (readout?.facts?.hit ?? (progress !== null && progress >= HIT_PCT)) : null,
      };
    }),
    content: content.data ?? [],
    gate: evs
      .filter((e) => e.type === "publish_gate")
      .map((e) => {
        const p = e.payload as { passed?: boolean; reasons?: string[] };
        return { passed: p.passed !== false, reasons: p.reasons ?? [], created_at: e.created_at };
      }),
    attempts: evs
      .filter((e) => e.type === "publish_attempt")
      .map((e) => ({ ...(e.payload as { tool: string; dry_run?: boolean; refused?: string; recipients?: number }), created_at: e.created_at })),
    subscribers: subscribers.count ?? 0,
    suppressions: suppressions.data ?? [],
    tasks: tasks.data ?? [],
    messagingUpdatedAt: messaging.data?.updated_at ?? null,
  });
}

export const EXECUTIVES: Record<ReviewerId, { name: string; role: string; facts: (b: Business) => Promise<Facts> }> = {
  cfo: {
    name: "CFO",
    role:
      "You are the CFO. You watch the money: cash, burn, runway, the revenue trend, and what the agents " +
      "spend (model calls and discounts). Flag anything that shortens runway or wastes money.",
    facts: financeFacts,
  },
  coo: {
    name: "COO",
    role:
      "You are the COO. You keep operations running: find failed, stuck and slow work across departments, " +
      "and say what should be retried, reassigned or escalated.",
    facts: opsFacts,
  },
  chief_of_staff: {
    name: "Chief of Staff",
    role:
      "You are the Chief of Staff. You write the founder's daily brief: what happened in the last 24 hours, " +
      "what needs the founder's decision, and the top risks. Use plain words, no jargon.",
    facts: briefFacts,
  },
  marketing: {
    name: "Marketing",
    role:
      "You are the Marketing lead writing the weekly Marketing review for the founder. Cover the same sections " +
      "every week: campaigns (progress against target, hit rate), content drafted and published, what the publish " +
      "gate blocked and why, publishing and newsletter health, and the audience (consent and unsubscribes). Say " +
      "plainly when publishing is a dry run, so nothing actually went out. Recommend the next steps for Marketing, " +
      "Growth or Sales.",
    facts: marketingFacts,
  },
};

const REPORT_SHAPE =
  '{"headline": string (one sentence, the single most important point), "summary": string (2-4 sentences), ' +
  '"findings": [{"title": string, "detail": string, "severity": "info"|"warning"|"critical"}] (at most 5), ' +
  '"recommendations": [{"action": string, "owner": string, "why": string}] (at most 4)}';

const OWNERS = ["founder", "ceo", "cfo", "coo", "chief_of_staff", ...DEPARTMENT_IDS].join(", ");

export async function executivesBlockedReason(business: { id: string; status: string }, agent: string) {
  if (business.status === "paused") return "agents are paused; resume them to run a review";
  return spendBlockedReason(business.id, agent);
}

export async function runExecutive(id: ReviewerId) {
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, name, type, goal, status, profile")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) throw new Error("no business seeded");

  const blocked = await executivesBlockedReason(business, id);
  if (blocked) {
    await supabase.from("events").insert({
      business_id: business.id,
      agent: id,
      type: "budget_blocked",
      payload: { reason: blocked },
    });
    return { skipped: blocked };
  }

  const exec = EXECUTIVES[id];
  try {
    const facts = await exec.facts(business);
    const report = await generateJsonForAgent(
      await resolveAgentModelConfig(business.id, id),
      ReportSchema,
      `${exec.role}\n\nThe company:\n${companyBrief(business, profileOf(business))}\n\n` +
        "Use only the numbers in FACTS and never invent numbers, names or events. If a fact is missing, or " +
        "comes from simulated data (data_source: simulated), say so plainly. Recommendation owners must be " +
        `one of: ${OWNERS}. JSON shape: ${REPORT_SHAPE}`,
      `FACTS (computed ${new Date().toISOString()}):\n${JSON.stringify(facts, null, 2)}`,
      async (costUsd, usage) => {
        await supabase.from("events").insert({
          business_id: business.id,
          agent: id,
          type: "llm_call",
          payload: { cost_usd: costUsd, ...usage, purpose: id === "marketing" ? "marketing_review" : "executive_review" },
        });
      },
    );

    const { data: saved, error } = await supabase
      .from("reports")
      .insert({
        business_id: business.id,
        agent: id,
        headline: report.headline,
        summary: report.summary,
        body: { findings: report.findings.slice(0, 5), recommendations: report.recommendations.slice(0, 4), facts },
      })
      .select("id")
      .single();
    if (error) throw error;

    await supabase.from("events").insert({
      business_id: business.id,
      agent: id,
      type: "report_created",
      payload: { report_id: saved.id, headline: report.headline },
    });
    if (id === "chief_of_staff") {
      await notify({ type: "daily_brief", title: `Daily brief: ${report.headline}`, detail: report.summary });
    }
    return { reportId: saved.id as string };
  } catch (err) {
    await supabase.from("events").insert({
      business_id: business.id,
      agent: id,
      type: "agent_error",
      payload: { ok: false, reason: (err as Error).message },
    });
    throw err;
  }
}

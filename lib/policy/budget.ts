import { getSupabase } from "@/lib/supabase/server";
import {
  evaluateBudgetPolicy,
  windowBounds,
  type BudgetPolicyRecord,
  type BudgetScopeType,
  type BudgetWindowKind,
} from "@/lib/policy/budget-math";

export { evaluateBudgetPolicy, evaluateHierarchySpend, windowBounds } from "@/lib/policy/budget-math";
export type { BudgetPolicyRecord, BudgetScopeType, BudgetWindowKind };

// STEVE_PLAN.md 2.8/7: "runaway cost" mitigation. The founder sets caps on the
// Rules page (budgets table) and Paperclip-style hierarchical credit caps
// (budget_policies table: company -> department -> agent/bot across daily, monthly, or lifetime).
export const DAILY_COST_CAP_USD = 5;
export const ALL_AGENTS = "*";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function todaySpendUsd(agent?: string) {
  let query = getSupabase().from("events").select("payload").eq("type", "llm_call").gte("created_at", startOfToday());
  if (agent) query = query.eq("agent", agent);
  const { data } = await query;
  return (data ?? []).reduce((sum, e) => sum + Number((e.payload as { cost_usd?: number })?.cost_usd ?? 0), 0);
}

export async function spendCentsInWindow(
  businessId: string,
  windowKind: BudgetWindowKind,
  scopeType: BudgetScopeType,
  scopeId: string,
): Promise<number> {
  const { start, end } = windowBounds(windowKind);
  let query = getSupabase()
    .from("events")
    .select("agent, payload, created_at")
    .eq("business_id", businessId)
    .eq("type", "llm_call");

  if (windowKind !== "lifetime") {
    query = query.gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  }
  if (scopeType === "department") {
    query = query.eq("agent", scopeId);
  } else if (scopeType === "agent") {
    const [baseAgent, botId] = scopeId.split(":");
    query = query.eq("agent", baseAgent);
    const { data } = await query;
    const rows = (data ?? []).filter((r) => {
      if (!botId) return true;
      const p = r.payload as { bot_id?: string } | null;
      return p?.bot_id === botId;
    });
    return Math.round(
      rows.reduce((sum, e) => sum + Number((e.payload as { cost_usd?: number })?.cost_usd ?? 0), 0) * 100,
    );
  }

  const { data } = await query;
  return Math.round(
    (data ?? []).reduce((sum, e) => sum + Number((e.payload as { cost_usd?: number })?.cost_usd ?? 0), 0) * 100,
  );
}

export async function budgetsFor(businessId: string) {
  const { data } = await getSupabase().from("budgets").select("agent, daily_usd").eq("business_id", businessId);
  return (data ?? []).map((b) => ({ agent: b.agent as string, daily_usd: Number(b.daily_usd) }));
}

export async function budgetPoliciesFor(businessId: string): Promise<BudgetPolicyRecord[]> {
  const { data } = await getSupabase()
    .from("budget_policies")
    .select("id, scope_type, scope_id, window_kind, amount_cents, warn_percent, hard_stop_enabled, is_active")
    .eq("business_id", businessId)
    .eq("is_active", true);
  return (data ?? []) as BudgetPolicyRecord[];
}

export async function dailyCapUsd(businessId: string) {
  return (await budgetsFor(businessId)).find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;
}

async function recordIncidentIfNeeded(
  businessId: string,
  policy: BudgetPolicyRecord,
  thresholdType: "warning" | "hard_stop",
  observedCents: number,
) {
  if (!policy.id) return;
  const { start } = windowBounds(policy.window_kind);
  await getSupabase()
    .from("budget_incidents")
    .upsert(
      {
        business_id: businessId,
        policy_id: policy.id,
        scope_type: policy.scope_type,
        scope_id: policy.scope_id,
        window_kind: policy.window_kind,
        window_start: start.toISOString(),
        threshold_type: thresholdType,
        amount_limit_cents: policy.amount_cents,
        amount_observed_cents: observedCents,
        status: "open",
      },
      { onConflict: "policy_id,window_start,threshold_type", ignoreDuplicates: true },
    );
}

// Null when the agent may spend; otherwise a plain-language reason it can't.
export async function spendBlockedReason(businessId: string, agent: string, botId?: string) {
  const budgets = await budgetsFor(businessId);
  const cap = budgets.find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;
  if ((await todaySpendUsd()) >= cap) return `the daily cost cap for all agents ($${cap}) is reached`;

  const own = budgets.find((b) => b.agent === agent);
  if (own && (await todaySpendUsd(agent)) >= own.daily_usd) {
    return `${agent}'s daily budget ($${own.daily_usd}) is reached`;
  }

  // Paperclip-style hierarchical credit policies (company -> department -> agent/bot)
  const policies = await budgetPoliciesFor(businessId);
  const applicable = policies.filter((p) => {
    if (p.scope_type === "company") return p.scope_id === ALL_AGENTS;
    if (p.scope_type === "department") return p.scope_id === agent;
    if (p.scope_type === "agent") return p.scope_id === agent || (botId ? p.scope_id === `${agent}:${botId}` : false);
    return false;
  });

  for (const p of applicable) {
    const observed = await spendCentsInWindow(businessId, p.window_kind, p.scope_type, p.scope_id);
    const res = evaluateBudgetPolicy(p, observed);
    if (res.status === "hard_stop") {
      await recordIncidentIfNeeded(businessId, p, "hard_stop", observed);
      if (res.blocked && res.reason) return res.reason;
    } else if (res.status === "warning") {
      await recordIncidentIfNeeded(businessId, p, "warning", observed);
    }
  }

  return null;
}

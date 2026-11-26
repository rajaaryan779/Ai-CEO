import { getSupabase } from "@/lib/supabase/server";

// STEVE_PLAN.md 2.8/7: "runaway cost" mitigation. The founder sets caps on the
// Rules page (budgets table): agent '*' caps all agents combined, any other row
// caps one agent. This default applies until a combined cap is saved.
// ponytail: spend is summed from today's llm_call events rather than a running
// counter table — accurate at this volume; add a counter if the log gets large.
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

export async function budgetsFor(businessId: string) {
  const { data } = await getSupabase().from("budgets").select("agent, daily_usd").eq("business_id", businessId);
  return (data ?? []).map((b) => ({ agent: b.agent as string, daily_usd: Number(b.daily_usd) }));
}

export async function dailyCapUsd(businessId: string) {
  return (await budgetsFor(businessId)).find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;
}

// Null when the agent may spend; otherwise a plain-language reason it can't.
export async function spendBlockedReason(businessId: string, agent: string) {
  const budgets = await budgetsFor(businessId);
  const cap = budgets.find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;
  if ((await todaySpendUsd()) >= cap) return `the daily cost cap for all agents ($${cap}) is reached`;

  const own = budgets.find((b) => b.agent === agent);
  if (own && (await todaySpendUsd(agent)) >= own.daily_usd) {
    return `${agent}'s daily budget ($${own.daily_usd}) is reached`;
  }
  return null;
}

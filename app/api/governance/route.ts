import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { ALL_AGENTS } from "@/lib/policy/budget";
import { BUDGET_AGENTS } from "@/lib/policy/scopes";
import { guarded } from "@/lib/auth/guard";

const AGENT_IDS = new Set(BUDGET_AGENTS.map((a) => a.id));

const GovernanceSchema = z.object({
  daily_cap_usd: z
    .number({ error: "the daily cap must be a number" })
    .min(0, { error: "the daily cap can't be negative" })
    .max(1000, { error: "keep the daily cap at $1,000 or less" }),
  approval_ttl_hours: z
    .number({ error: "the approval time limit must be a number" })
    .min(1, { error: "give approvals at least 1 hour" })
    .max(720, { error: "keep the approval time limit at 30 days or less" }),
  agent_budgets: z
    .record(z.string(), z.number().min(0, { error: "budgets can't be negative" }).nullable())
    .refine((b) => Object.keys(b).every((k) => AGENT_IDS.has(k)), { error: "unknown agent in budgets" }),
});

// ponytail: no login check, same as every other dashboard route today; once
// Supabase Auth lands, only owners should change budgets (STEVE_PLAN.md 2.9).
async function handlePut(request: Request) {
  const parsed = GovernanceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { daily_cap_usd, approval_ttl_hours, agent_budgets } = parsed.data;
  const set = [
    { agent: ALL_AGENTS, daily_usd: daily_cap_usd },
    ...Object.entries(agent_budgets)
      .filter(([, v]) => v !== null)
      .map(([agent, daily_usd]) => ({ agent, daily_usd: daily_usd as number })),
  ];
  const cleared = Object.entries(agent_budgets)
    .filter(([, v]) => v === null)
    .map(([agent]) => agent);

  const { error: upsertError } = await supabase
    .from("budgets")
    .upsert(set.map((b) => ({ ...b, business_id: business.id })));
  if (upsertError) return NextResponse.json({ error: upsertError.message }, { status: 500 });
  if (cleared.length) {
    await supabase.from("budgets").delete().eq("business_id", business.id).in("agent", cleared);
  }
  await supabase.from("businesses").update({ approval_ttl_hours }).eq("id", business.id);

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "founder",
    type: "governance_updated",
    payload: { daily_cap_usd, approval_ttl_hours, agent_budgets },
  });
  return NextResponse.json({ saved: true });
}

export const PUT = guarded(handlePut);

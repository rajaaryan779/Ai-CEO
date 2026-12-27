import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { BudgetPolicyUpsertSchema } from "@/lib/marketing/schemas";
import { budgetPoliciesFor, spendCentsInWindow } from "@/lib/policy/budget";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

async function handleGet() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const policies = await budgetPoliciesFor(business.id);
  const enriched = await Promise.all(
    policies.map(async (p) => ({
      ...p,
      observed_cents: await spendCentsInWindow(business.id, p.window_kind, p.scope_type, p.scope_id),
    })),
  );
  const { data: incidents } = await getSupabase()
    .from("budget_incidents")
    .select("*")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ policies: enriched, incidents: incidents ?? [] });
}

async function handlePost(request: Request) {
  const parsed = BudgetPolicyUpsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid policy" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { amount_usd, ...rest } = parsed.data;
  const { data, error } = await getSupabase()
    .from("budget_policies")
    .upsert(
      {
        business_id: business.id,
        ...rest,
        metric: "billed_cents",
        amount_cents: Math.round(amount_usd * 100),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,scope_type,scope_id,metric,window_kind" },
    )
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ policy: data });
}

async function handleDelete(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { error } = await getSupabase()
    .from("budget_policies")
    .delete()
    .eq("id", id)
    .eq("business_id", business.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);

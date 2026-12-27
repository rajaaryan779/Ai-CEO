import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { isValidScope } from "@/lib/policy/scopes";
import { guarded } from "@/lib/auth/guard";

const RuleSchema = z.object({
  rule: z.string({ error: "describe the rule" }).trim().min(3, { error: "describe the rule" }).max(200),
  scope: z.string().refine(isValidScope, { error: "pick who the rule applies to" }),
  action: z.enum(["deny", "require_approval"], { error: "pick block or needs approval" }),
  max_amount_usd: z.number().positive({ error: "the amount must be above $0" }).optional(),
  banned_phrases: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
});

async function firstBusinessId() {
  const { data } = await getSupabase()
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id as string | undefined;
}

// ponytail: no login check, same as every other dashboard route today; once
// Supabase Auth lands, only owners should change rules (STEVE_PLAN.md 2.9).
async function handlePost(request: Request) {
  const parsed = RuleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const businessId = await firstBusinessId();
  if (!businessId) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { rule, scope, action, max_amount_usd, banned_phrases } = parsed.data;
  const limits = {
    ...(max_amount_usd && { max_amount_usd }),
    ...(banned_phrases?.length && { banned_phrases }),
  };
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("policies")
    .insert({
      business_id: businessId,
      rule,
      scope,
      action,
      limits,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "founder",
    type: "rule_changed",
    payload: { change: "added", rule, scope, action, ...limits },
  });
  return NextResponse.json({ id: data.id });
}

async function handleDelete(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const businessId = await firstBusinessId();
  if (!id || !businessId) return NextResponse.json({ error: "rule id required" }, { status: 400 });

  const supabase = getSupabase();
  const { data: removed } = await supabase
    .from("policies")
    .delete()
    .eq("id", id)
    .eq("business_id", businessId)
    .select("rule, scope, action");
  if (!removed?.length) return NextResponse.json({ error: "rule not found" }, { status: 404 });

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "founder",
    type: "rule_changed",
    payload: { change: "removed", ...removed[0] },
  });
  return NextResponse.json({ removed: id });
}

export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);

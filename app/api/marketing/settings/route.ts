import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { DepartmentSettingsPatchSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

async function handleGet() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const { data } = await getSupabase()
    .from("marketing_department_settings")
    .select("*")
    .eq("business_id", business.id)
    .maybeSingle();
  return NextResponse.json({ settings: data ?? null });
}

async function handlePatch(request: Request) {
  const parsed = DepartmentSettingsPatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid settings" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("marketing_department_settings")
    .upsert(
      { business_id: business.id, ...parsed.data, updated_at: new Date().toISOString() },
      { onConflict: "business_id" },
    )
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (parsed.data.daily_spend_cap_usd !== undefined) {
    await supabase
      .from("budgets")
      .upsert(
        { business_id: business.id, agent: "marketing", daily_usd: parsed.data.daily_spend_cap_usd },
        { onConflict: "business_id,agent" },
      );
  }
  return NextResponse.json({ settings: data });
}

export const GET = guarded(handleGet);
export const PATCH = guarded(handlePatch);

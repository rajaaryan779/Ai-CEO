import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { BotConfigPatchSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";

export async function PATCH(request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  const def = MARKETING_BOTS.find((b) => b.id === botId);
  if (!def) return NextResponse.json({ error: "unknown marketing bot" }, { status: 404 });

  const parsed = BotConfigPatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid bot config" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { credit_cap_usd, credit_window, ...botFields } = parsed.data;
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("marketing_bot_configs")
    .upsert(
      {
        business_id: business.id,
        bot_id: botId,
        display_name: botFields.display_name ?? def.name,
        title: botFields.title ?? def.title,
        role_summary: botFields.role_summary ?? def.roleSummary,
        ...botFields,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,bot_id" },
    )
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (credit_cap_usd !== undefined) {
    const windowKind = credit_window ?? "lifetime";
    await supabase.from("budget_policies").upsert(
      {
        business_id: business.id,
        scope_type: "agent",
        scope_id: `marketing:${botId}`,
        metric: "billed_cents",
        window_kind: windowKind,
        amount_cents: Math.round(credit_cap_usd * 100),
        warn_percent: 80,
        hard_stop_enabled: true,
        is_active: credit_cap_usd > 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,scope_type,scope_id,metric,window_kind" },
    );
  }

  return NextResponse.json({ bot: data });
}

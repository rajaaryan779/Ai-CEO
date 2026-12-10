import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { ManualPostCreateSchema, SchedulePatchSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";

export async function POST(request: Request) {
  const parsed = ManualPostCreateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid post" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("content_items")
    .insert({
      business_id: business.id,
      department: "marketing",
      title: parsed.data.title,
      kind: parsed.data.kind,
      channel: parsed.data.channel,
      body: parsed.data.body,
      status: "approved",
      scheduled_for: new Date(parsed.data.scheduled_for).toISOString(),
      idempotency_key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}

export async function PATCH(request: Request) {
  const parsed = SchedulePatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid schedule" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const supabase = getSupabase();
  const { data: existing } = await supabase
    .from("content_items")
    .select("id, status")
    .eq("id", parsed.data.id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "content item not found" }, { status: 404 });
  if (existing.status === "published") return NextResponse.json({ error: "cannot reschedule already-published item" }, { status: 400 });

  const update: Record<string, unknown> = { scheduled_for: parsed.data.scheduled_for };
  if (parsed.data.channel) update.channel = parsed.data.channel;

  const { data, error } = await supabase
    .from("content_items")
    .update(update)
    .eq("id", parsed.data.id)
    .eq("business_id", business.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}

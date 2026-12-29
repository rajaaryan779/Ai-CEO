import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { ClaimCreateSchema, ClaimPatchSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

async function handlePost(request: Request) {
  const parsed = ClaimCreateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid claim" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("claims_library")
    .insert({ business_id: business.id, ...parsed.data, status: "active" })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ claim: data });
}

async function handlePatch(request: Request) {
  const parsed = ClaimPatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid claim update" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("claims_library")
    .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("business_id", business.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ claim: data });
}

export const POST = guarded(handlePost);
export const PATCH = guarded(handlePatch);

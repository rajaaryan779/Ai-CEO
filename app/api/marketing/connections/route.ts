import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { DepartmentConnectionUpsertSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { maskConfigSecrets } from "@/lib/marketing/connector-schemas";
import { guarded } from "@/lib/auth/guard";

async function handleGet() {
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data } = await getSupabase()
    .from("department_connections")
    .select("*")
    .eq("business_id", business.id)
    .eq("department", "marketing")
    .order("platform", { ascending: true });

  const connections = (data ?? []).map((conn) => ({
    ...conn,
    config: maskConfigSecrets((conn.config as Record<string, unknown>) ?? {}),
  }));
  return NextResponse.json({ connections });
}

async function handlePost(request: Request) {
  const parsed = DepartmentConnectionUpsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid connection" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("department_connections")
    .upsert(
      {
        business_id: business.id,
        department: "marketing",
        ...parsed.data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,department,platform" },
    )
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    connection: data
      ? { ...data, config: maskConfigSecrets((data.config as Record<string, unknown>) ?? {}) }
      : null,
  });
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);

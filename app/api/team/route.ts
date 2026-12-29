import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { guarded } from "@/lib/auth/guard";

const MemberSchema = z.object({
  name: z.string({ error: "a name is required" }).trim().min(1, { error: "a name is required" }).max(100),
  title: z.string().trim().max(100).optional(),
  email: z.email({ error: "that email doesn't look right" }).optional().or(z.literal("")),
  owns: z
    .array(z.string())
    .default([])
    .refine((o) => o.every((d) => (DEPARTMENT_IDS as string[]).includes(d)), { error: "unknown department" }),
  expert_reviewer: z.boolean().default(false),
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

// ponytail: no login check, same as every other dashboard route today.
async function handlePost(request: Request) {
  const parsed = MemberSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const businessId = await firstBusinessId();
  if (!businessId) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { name, title, email, owns, expert_reviewer } = parsed.data;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("team_members")
    .insert({ business_id: businessId, name, title: title || null, email: email || null, owns, expert_reviewer })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "founder",
    type: "team_member_added",
    payload: { name, title: title || null, supervises: owns, expert_reviewer },
  });
  return NextResponse.json({ id: data.id });
}

// Body: {id, expert_reviewer}. Marks or unmarks a member as expert reviewer.
async function handlePatch(request: Request) {
  const parsed = z
    .object({ id: z.string().min(1), expert_reviewer: z.boolean() })
    .safeParse(await request.json().catch(() => null));
  const businessId = await firstBusinessId();
  if (!parsed.success || !businessId) return NextResponse.json({ error: "member id and expert_reviewer required" }, { status: 400 });

  const { id, expert_reviewer } = parsed.data;
  const supabase = getSupabase();
  const { data } = await supabase
    .from("team_members")
    .update({ expert_reviewer })
    .eq("id", id)
    .eq("business_id", businessId)
    .select("name");
  if (!data?.length) return NextResponse.json({ error: "team member not found" }, { status: 404 });

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "founder",
    type: "team_member_updated",
    payload: { name: data[0].name, expert_reviewer },
  });
  return NextResponse.json({ id, expert_reviewer });
}

async function handleDelete(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const businessId = await firstBusinessId();
  if (!id || !businessId) return NextResponse.json({ error: "member id required" }, { status: 400 });

  const supabase = getSupabase();
  const { data } = await supabase
    .from("team_members")
    .delete()
    .eq("id", id)
    .eq("business_id", businessId)
    .select("name");
  if (!data?.length) return NextResponse.json({ error: "team member not found" }, { status: 404 });

  await supabase.from("events").insert({
    business_id: businessId,
    agent: "founder",
    type: "team_member_removed",
    payload: { name: data[0].name },
  });
  return NextResponse.json({ removed: id });
}

export const POST = guarded(handlePost);
export const PATCH = guarded(handlePatch);
export const DELETE = guarded(handleDelete);

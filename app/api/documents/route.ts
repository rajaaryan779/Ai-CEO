import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { DOCUMENT_KINDS } from "@/lib/knowledge/kinds";

const DocumentSchema = z.object({
  title: z.string({ error: "a title is required" }).trim().min(1, { error: "a title is required" }).max(200),
  kind: z.enum(DOCUMENT_KINDS, { error: "pick a document type" }),
  body: z
    .string({ error: "the document is empty" })
    .trim()
    .min(1, { error: "the document is empty" })
    .max(100_000, { error: "keep documents under 100,000 characters (split longer ones)" }),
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

const fail = (error: z.ZodError) =>
  NextResponse.json({ error: error.issues.map((i) => i.message).join("; ") }, { status: 400 });

async function log(businessId: string, type: string, title: string) {
  await getSupabase().from("events").insert({ business_id: businessId, agent: "founder", type, payload: { title } });
}

// ponytail: no login check, same as every other dashboard route today.
export async function POST(request: Request) {
  const parsed = DocumentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error);
  const businessId = await firstBusinessId();
  if (!businessId) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("documents")
    .insert({ business_id: businessId, ...parsed.data })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await log(businessId, "document_added", parsed.data.title);
  return NextResponse.json({ id: data.id });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = DocumentSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error);
  const businessId = await firstBusinessId();
  if (!businessId || typeof body?.id !== "string") return NextResponse.json({ error: "document id required" }, { status: 400 });

  const { data } = await getSupabase()
    .from("documents")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("business_id", businessId)
    .select("id");
  if (!data?.length) return NextResponse.json({ error: "document not found" }, { status: 404 });
  await log(businessId, "document_updated", parsed.data.title);
  return NextResponse.json({ id: body.id });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const businessId = await firstBusinessId();
  if (!id || !businessId) return NextResponse.json({ error: "document id required" }, { status: 400 });

  const { data } = await getSupabase()
    .from("documents")
    .delete()
    .eq("id", id)
    .eq("business_id", businessId)
    .select("title");
  if (!data?.length) return NextResponse.json({ error: "document not found" }, { status: 404 });
  await log(businessId, "document_removed", data[0].title);
  return NextResponse.json({ removed: id });
}

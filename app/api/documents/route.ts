import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { DOCUMENT_KINDS } from "@/lib/knowledge/kinds";
import { deleteDocument, ingestDocument, reindexDocument } from "@/lib/knowledge/ingest";
import { guarded } from "@/lib/auth/guard";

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

async function handlePost(request: Request) {
  const parsed = DocumentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error);
  const businessId = await firstBusinessId();
  if (!businessId) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  try {
    const doc = await ingestDocument(
      { businessId, ...parsed.data, scope: {}, source: { type: "manual" } },
      (task) => after(task),
    );
    await log(businessId, "document_added", parsed.data.title);
    return NextResponse.json({ id: doc.id, index_status: doc.index_status, chunks: doc.chunks, ...(doc.error ? { index_error: doc.error } : {}) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

async function handlePut(request: Request) {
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
  // Re-chunk and re-embed the new text; a failure shows on the document's index status.
  const indexed = await reindexDocument(body.id, (task) => after(task)).catch((err: Error) => ({ index_status: "failed", error: err.message }));
  return NextResponse.json({ id: body.id, index_status: indexed.index_status });
}

async function handleDelete(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const businessId = await firstBusinessId();
  if (!id || !businessId) return NextResponse.json({ error: "document id required" }, { status: 400 });

  const title = await deleteDocument(businessId, id).catch(() => null);
  if (!title) return NextResponse.json({ error: "document not found" }, { status: 404 });
  await log(businessId, "document_removed", title);
  return NextResponse.json({ removed: id });
}

export const POST = guarded(handlePost);
export const PUT = guarded(handlePut);
export const DELETE = guarded(handleDelete);

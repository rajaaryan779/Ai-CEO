import { NextResponse, after } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { normalizeKnowledgeScope } from "@/lib/marketing/rag";
import { deleteDocument, ingestDocument } from "@/lib/knowledge/ingest";
import { DepartmentUploadSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const scope = normalizeKnowledgeScope(searchParams.get("scope"));
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  if (!query) return NextResponse.json({ hits: [] });

  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("search_department_documents", {
    p_business_id: business.id,
    p_department: "marketing",
    p_scope: scope,
    p_query: query,
    p_limit: 8,
  });

  if (!error && data) {
    return NextResponse.json({ hits: data, scope });
  }

  // Fallback to simple ILIKE over documents when migration RPC isn't pushed yet.
  let fallback = supabase
    .from("documents")
    .select("id, title, kind, body, department")
    .eq("business_id", business.id)
    .ilike("body", `%${query}%`)
    .limit(8);
  if (scope === "department_only") fallback = fallback.eq("department", "marketing");
  if (scope === "global_only") fallback = fallback.is("department", null);
  const { data: rows } = await fallback;

  return NextResponse.json({
    hits: (rows ?? []).map((r) => ({
      id: r.id,
      document_id: r.id,
      title: r.title,
      kind: r.kind,
      department: r.department,
      content: r.body.slice(0, 400),
      score: 1,
    })),
    scope,
  });
}

async function handlePost(request: Request) {
  const parsed = DepartmentUploadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid document" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const department = parsed.data.scope === "department" ? "marketing" : null;
  try {
    const doc = await ingestDocument(
      {
        businessId: business.id,
        title: parsed.data.title,
        kind: parsed.data.kind,
        body: parsed.data.body,
        scope: { department },
        source: { type: "manual" },
      },
      (task) => after(task),
    );
    return NextResponse.json({
      document: { id: doc.id, title: doc.title, kind: parsed.data.kind, department, created_at: doc.created_at },
      chunks_indexed: doc.chunks,
      index_status: doc.index_status,
      ...(doc.error ? { index_error: doc.error } : {}),
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

async function handleDelete(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  try {
    await deleteDocument(business.id, id);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);

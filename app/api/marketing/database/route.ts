import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { chunkDocument, normalizeKnowledgeScope } from "@/lib/marketing/rag";
import { DepartmentUploadSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";

export async function GET(request: Request) {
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

export async function POST(request: Request) {
  const parsed = DepartmentUploadSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid document" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const supabase = getSupabase();
  const department = parsed.data.scope === "department" ? "marketing" : null;
  const { data: doc, error } = await supabase
    .from("documents")
    .insert({
      business_id: business.id,
      title: parsed.data.title,
      kind: parsed.data.kind,
      body: parsed.data.body,
      department,
    })
    .select("id, title, kind, department, created_at")
    .single();
  if (error || !doc) return NextResponse.json({ error: error?.message ?? "could not save document" }, { status: 500 });

  const chunks = chunkDocument(parsed.data.body);
  if (chunks.length > 0) {
    await supabase.from("document_chunks").insert(
      chunks.map((content, chunk_index) => ({
        document_id: doc.id,
        business_id: business.id,
        department,
        chunk_index,
        content,
      })),
    );
  }

  return NextResponse.json({ document: doc, chunks_indexed: chunks.length });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { error } = await getSupabase().from("documents").delete().eq("id", id).eq("business_id", business.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

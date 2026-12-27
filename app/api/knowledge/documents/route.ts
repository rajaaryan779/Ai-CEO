import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { DOCUMENT_KINDS } from "@/lib/knowledge/kinds";
import { scopeFromParams } from "@/lib/knowledge/core";
import { extractText, MAX_FILE_BYTES } from "@/lib/knowledge/extract";
import { deleteDocument, ingestDocument } from "@/lib/knowledge/ingest";
import { guarded } from "@/lib/auth/guard";

const FieldsSchema = z.object({
  scope: z.enum(["company", "department", "agent"]).default("company"),
  department: z.string().trim().min(1).max(60).optional(),
  agent_key: z.string().trim().min(1).max(80).optional(),
  kind: z.enum(DOCUMENT_KINDS).default("other"),
  title: z.string().trim().min(1).max(200).optional(),
});
const JsonSchema = FieldsSchema.extend({
  title: z.string().trim().min(1, "a title is required").max(200),
  body: z.string().trim().min(1, "the document is empty").max(1_000_000),
});

type DocResult = { id: string | null; title: string; index_status: string; chunks: number; error?: string };

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const optional = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v : undefined);

async function handlePost(request: Request) {
  const business = await getPrimaryBusiness();
  if (!business) return bad("no business seeded");
  const isForm = (request.headers.get("content-type") ?? "").includes("multipart/form-data");

  let fields: z.infer<typeof FieldsSchema>;
  let inputs: Array<{ title: string; body?: string; file?: File }>;
  if (isForm) {
    const form = await request.formData().catch(() => null);
    if (!form) return bad("invalid form data");
    const parsed = FieldsSchema.safeParse({
      scope: optional(form.get("scope")),
      department: optional(form.get("department")),
      agent_key: optional(form.get("agent_key")),
      kind: optional(form.get("kind")),
      title: optional(form.get("title")),
    });
    if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "invalid fields");
    fields = parsed.data;
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (!files.length) return bad("attach at least one file in 'files'");
    if (files.length > 20) return bad("upload at most 20 files at a time");
    inputs = files.map((file) => ({
      file,
      title: files.length === 1 && fields.title ? fields.title : file.name.replace(/\.[^.]+$/, "") || file.name,
    }));
  } else {
    const parsed = JsonSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "invalid document");
    fields = parsed.data;
    inputs = [{ title: parsed.data.title, body: parsed.data.body }];
  }

  const scope = scopeFromParams(fields.scope, fields.department, fields.agent_key);
  if ("error" in scope) return bad(scope.error);

  const documents: DocResult[] = [];
  for (const input of inputs) {
    try {
      let body = input.body ?? "";
      let source: Parameters<typeof ingestDocument>[0]["source"] = { type: "manual" };
      if (input.file) {
        if (input.file.size > MAX_FILE_BYTES) throw new Error(`"${input.file.name}" is larger than 20 MB`);
        const extracted = await extractText({
          buffer: Buffer.from(await input.file.arrayBuffer()),
          fileName: input.file.name,
          mimeType: input.file.type,
        });
        body = extracted.text;
        source = { type: extracted.sourceType, fileName: input.file.name, mimeType: input.file.type || undefined, sizeBytes: input.file.size };
      }
      const res = await ingestDocument(
        { businessId: business.id, title: input.title, body, kind: fields.kind, scope, source },
        (task) => after(task),
      );
      documents.push({ id: res.id, title: res.title, index_status: res.index_status, chunks: res.chunks, ...(res.error ? { error: res.error } : {}) });
    } catch (err) {
      documents.push({ id: null, title: input.title, index_status: "failed", chunks: 0, error: (err as Error).message });
    }
  }
  return NextResponse.json({ documents });
}

async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = scopeFromParams(searchParams.get("scope"), searchParams.get("department"), searchParams.get("agent_key"));
  if ("error" in scope) return bad(scope.error);
  const business = await getPrimaryBusiness();
  if (!business) return bad("no business seeded");
  const supabase = getSupabase();
  const scopes = [scope.scopeKey];

  const count = (table: string) =>
    supabase.from(table).select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("scope_key", scope.scopeKey);
  const [docsRes, statsRes, chunksRes, entitiesRes, relationsRes] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, kind, scope_key, source_type, file_name, size_bytes, index_status, index_error, created_at, updated_at")
      .eq("business_id", business.id)
      .eq("scope_key", scope.scopeKey)
      .order("updated_at", { ascending: false })
      .limit(500),
    supabase.rpc("knowledge_doc_stats", { p_business_id: business.id, p_scopes: scopes }),
    count("document_chunks"),
    count("kg_entities"),
    count("kg_relations"),
  ]);
  if (docsRes.error) return bad(`knowledge tables not ready (apply 20261214000000_knowledge_graph_rag.sql): ${docsRes.error.message}`, 500);

  const perDoc = new Map(((statsRes.data ?? []) as Array<{ document_id: string; chunk_count: number; entity_count: number }>).map((s) => [s.document_id, s]));
  const documents = (docsRes.data ?? []).map((d) => ({
    ...d,
    chunk_count: perDoc.get(d.id)?.chunk_count ?? 0,
    entity_count: perDoc.get(d.id)?.entity_count ?? 0,
  }));
  return NextResponse.json({
    documents,
    stats: {
      documents: documents.length,
      chunks: chunksRes.count ?? 0,
      entities: entitiesRes.count ?? 0,
      relations: relationsRes.count ?? 0,
    },
  });
}

async function handleDelete(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return bad("id required");
  const business = await getPrimaryBusiness();
  if (!business) return bad("no business seeded");
  try {
    const title = await deleteDocument(business.id, id);
    if (!title) return bad("document not found", 404);
    return NextResponse.json({ removed: id, title });
  } catch (err) {
    return bad((err as Error).message, 500);
  }
}

export const POST = guarded(handlePost);
export const GET = guarded(handleGet);
export const DELETE = guarded(handleDelete);

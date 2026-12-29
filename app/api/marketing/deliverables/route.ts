import { NextResponse } from "next/server";
import { z } from "zod";
import { CONTENT_TYPE, listDeliverables, readDeliverableFile } from "@/lib/intelligence/deliverables";
import { DOC_EXTENSION, docFormat, renderDocument } from "@/lib/intelligence/doc-format";
import { getSupabase } from "@/lib/supabase/server";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

const CreateSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  competitor_urls: z.array(z.string().url()).max(5).default([]),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET: the stored files. ?file=<name> or ?document=<id> downloads one as it is stored
// (Markdown); &as=word or &as=html converts it for that download only.
async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const file = searchParams.get("file");

  const as = searchParams.get("as");
  const documentId = searchParams.get("document");

  if (documentId) {
    const business = await getPrimaryBusiness();
    const { data: doc } = business && UUID_RE.test(documentId)
      ? await getSupabase().from("documents").select("title, body").eq("id", documentId).eq("business_id", business.id).maybeSingle()
      : { data: null };
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    const format = docFormat(as) === "json" ? "md" : docFormat(as);
    const ext = DOC_EXTENSION[format];
    const name = String(doc.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "document";
    return new Response(renderDocument(String(doc.title), String(doc.body ?? ""), format), {
      headers: { "Content-Type": CONTENT_TYPE[ext], "Content-Disposition": `attachment; filename="${name}.${ext}"` },
    });
  }

  if (file) {
    const found = readDeliverableFile(file, as);
    if (!found) {
      return NextResponse.json({ error: "Deliverable file not found" }, { status: 404 });
    }
    return new Response(new Uint8Array(found.content), {
      headers: {
        "Content-Type": found.contentType,
        "Content-Disposition": `attachment; filename="${found.filename}"`,
      },
    });
  }

  return NextResponse.json({ files: listDeliverables() });
}

async function handlePost(request: Request) {
  const parsed = CreateSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid payload" }, { status: 400 });
  }
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const result = await intelligenceTools.deep_research(
    { topic: parsed.data.topic, competitor_urls: parsed.data.competitor_urls },
    { businessId: business.id, taskId: "direct-research" },
  );
  return NextResponse.json(result);
}

export const GET = guarded(handleGet);
export const POST = guarded(handlePost);

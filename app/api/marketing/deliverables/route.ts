import { NextResponse } from "next/server";
import { z } from "zod";
import { listDeliverables, readDeliverableFile } from "@/lib/intelligence/deliverables";
import { intelligenceTools } from "@/lib/tools/intelligence";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

const CreateSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  competitor_urls: z.array(z.string().url()).max(5).default([]),
});

async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const file = searchParams.get("file");

  if (file) {
    const found = readDeliverableFile(file);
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

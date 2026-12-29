import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { scopeFromParams } from "@/lib/knowledge/core";
import { reindexDocument } from "@/lib/knowledge/ingest";
import { guarded } from "@/lib/auth/guard";

// {id} re-indexes one document and answers with its result.
// {scope, department?, agent_key?} re-indexes every document in that scope, and
// {all:true} backfills every document that is not indexed yet (both run after
// the response, one document at a time).
const BodySchema = z.union([
  z.object({ id: z.string().uuid() }),
  z.object({ all: z.literal(true) }),
  z.object({
    scope: z.enum(["company", "department", "agent"]),
    department: z.string().trim().min(1).optional(),
    agent_key: z.string().trim().min(1).optional(),
  }),
]);

async function handlePost(request: Request) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "send {id}, {scope, department?, agent_key?} or {all:true}" }, { status: 400 });
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });
  const supabase = getSupabase();
  const body = parsed.data;

  if ("id" in body) {
    const { data: own } = await supabase.from("documents").select("id").eq("id", body.id).eq("business_id", business.id).maybeSingle();
    if (!own) return NextResponse.json({ error: "document not found" }, { status: 404 });
    try {
      const res = await reindexDocument(body.id, (task) => after(task));
      return NextResponse.json({ documents: [{ id: res.id, title: res.title, index_status: res.index_status, chunks: res.chunks, ...(res.error ? { error: res.error } : {}) }] });
    } catch (err) {
      return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
  }

  let query = supabase.from("documents").select("id").eq("business_id", business.id);
  if ("all" in body) {
    query = query.neq("index_status", "indexed");
  } else {
    const scope = scopeFromParams(body.scope, body.department, body.agent_key);
    if ("error" in scope) return NextResponse.json({ error: scope.error }, { status: 400 });
    query = query.eq("scope_key", scope.scopeKey);
  }
  const { data, error } = await query.order("created_at", { ascending: true }).limit(2000);
  if (error) return NextResponse.json({ error: `knowledge tables not ready: ${error.message}` }, { status: 500 });
  const ids = (data ?? []).map((d) => d.id as string);

  after(async () => {
    for (const id of ids) {
      try {
        // Graph builds wait for each document so the model isn't flooded.
        const jobs: Array<() => Promise<void>> = [];
        await reindexDocument(id, (task) => jobs.push(task));
        for (const job of jobs) await job();
      } catch (err) {
        console.error(`[knowledge] reindex ${id} failed:`, (err as Error).message);
      }
    }
  });
  return NextResponse.json({ queued: ids.length, ids });
}

export const POST = guarded(handlePost);

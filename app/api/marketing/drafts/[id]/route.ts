import { NextResponse } from "next/server";
import { z } from "zod";
import { guarded } from "@/lib/auth/guard";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";

const Edit = z.object({ title: z.string().trim().min(1).max(500), body: z.string().trim().min(1).max(100_000) });
const EDITABLE = ["draft", "blocked", "rejected"];

// The founder's own edit of a draft. It goes back to "draft" with its old check cleared: the
// publish gate reads the new text before it can go out. A post waiting for approval or already
// live can't be changed here, so what was approved is what gets published.
async function handlePatch(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Edit.safeParse(await request.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    return NextResponse.json({ error: "A draft needs a title and some text." }, { status: 400 });
  }
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const { data, error } = await getSupabase()
    .from("content_items")
    .update({ ...parsed.data, status: "draft", gate: null })
    .eq("id", id)
    .eq("business_id", business.id)
    .in("status", EDITABLE)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "This draft is waiting for approval or already published, so it can't be edited." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export const PATCH = guarded(handlePatch);

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { guarded } from "@/lib/auth/guard";

const ApproveSchema = z.object({ document_id: z.string().uuid() });

// The founder approves a Messaging House: from then on it goes into agents'
// prompts (lib/knowledge/cag.ts), and the claims drafted with it become active
// substantiation at the publish gate.
async function handlePost(request: Request) {
  const parsed = ApproveSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "document_id (uuid) is required" }, { status: 400 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const supabase = getSupabase();
  const { data: doc } = await supabase
    .from("documents")
    .select("id, title, kind, approved_at")
    .eq("id", parsed.data.document_id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!doc || doc.kind !== "messaging") return NextResponse.json({ error: "messaging document not found" }, { status: 404 });

  const now = new Date().toISOString();
  // updated_at changes the knowledge corpus version, so cached knowledge packs refresh.
  const { error: docError } = await supabase
    .from("documents")
    .update({ approved_at: now, updated_at: now })
    .eq("id", doc.id);
  if (docError) return NextResponse.json({ error: `could not approve: ${docError.message}` }, { status: 500 });

  const { data: activated, error: claimError } = await supabase
    .from("claims_library")
    .update({ status: "active", updated_at: now })
    .eq("business_id", business.id)
    .eq("document_id", doc.id)
    .eq("status", "proposed")
    .select("id");
  const claimsNote = claimError
    ? `approved, but its claims were not activated (apply supabase/migrations/20261219020000_claims_proposed.sql): ${claimError.message}`
    : null;

  await supabase.from("events").insert({
    business_id: business.id,
    agent: "founder",
    type: "messaging_approved",
    payload: { document_id: doc.id, title: doc.title, claims_activated: activated?.length ?? 0 },
  });
  return NextResponse.json({ approved_at: now, claims_activated: activated?.length ?? 0, ...(claimsNote ? { warning: claimsNote } : {}) });
}

export const POST = guarded(handlePost);

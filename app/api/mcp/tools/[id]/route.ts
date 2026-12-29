import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { isUuid } from "@/lib/api/guards";
import { guarded } from "@/lib/auth/guard";

const Body = z.object({ permission: z.enum(["approval", "allowed", "blocked"]) });

// PATCH {permission}: whether agents must ask first, may use it, or never may.
async function handlePatch(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "tool not found" }, { status: 404 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'permission must be "approval", "allowed" or "blocked"' }, { status: 400 });
  }
  const { data, error } = await getSupabase()
    .from("mcp_tools")
    .update({ permission: parsed.data.permission })
    .eq("id", id)
    .select("id, permission")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "tool not found" }, { status: 404 });
  return NextResponse.json(data);
}

export const PATCH = guarded(handlePatch);

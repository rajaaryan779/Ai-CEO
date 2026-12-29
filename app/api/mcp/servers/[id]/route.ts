import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { listTools } from "@/lib/mcp/client";
import { startSignIn } from "@/lib/mcp/oauth";
import { Departments } from "@/lib/mcp/servers";
import { guarded } from "@/lib/auth/guard";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("test") }),
  z.object({ action: z.literal("remove") }),
  z.object({ action: z.literal("signin") }),
  z.object({ action: z.literal("update"), departments: Departments.optional(), publishes: z.boolean().optional() }),
]);

// POST {action: "test"} connects, lists the tools and saves them (keeping each
// tool's permission); {action: "remove"} deletes the server and its tools (the
// founder's own config, not an agent action); {action: "update"} changes who
// can use it and whether it can publish.
async function handlePost(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'action must be "test", "remove", "signin" or "update"' }, { status: 400 });
  }
  const supabase = getSupabase();
  const { data: server } = await supabase.from("mcp_servers").select("*").eq("id", id).maybeSingle();
  if (!server) return NextResponse.json({ error: "server not found" }, { status: 404 });
  const body = parsed.data;

  if (body.action === "remove") {
    const { error } = await supabase.from("mcp_servers").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ removed: true });
  }

  // {action: "signin"} returns the provider's login page to open, or signedIn
  // when the saved login still works. The provider sends the founder back to
  // /api/mcp/oauth/callback on this same address.
  if (body.action === "signin") {
    if (server.auth !== "oauth" || !server.url) {
      return NextResponse.json({ error: "this server doesn't use OAuth sign-in" }, { status: 400 });
    }
    try {
      const redirect = await startSignIn(server, new URL("/api/mcp/oauth/callback", request.url).toString());
      return NextResponse.json(redirect ? { redirect } : { signedIn: true });
    } catch (err) {
      return NextResponse.json({ error: `sign-in could not start: ${(err as Error).message.slice(0, 300)}` }, { status: 502 });
    }
  }

  if (body.action === "update") {
    const patch = {
      ...(body.departments && { departments: body.departments }),
      ...(body.publishes !== undefined && { publishes: body.publishes }),
    };
    const { error } = await supabase.from("mcp_servers").update(patch).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ updated: true });
  }

  const tested_at = new Date().toISOString();
  try {
    const tools = await listTools(server);
    if (tools.length) {
      // Only these columns are written, so a tool's existing permission stays.
      const { error } = await supabase
        .from("mcp_tools")
        .upsert(
          tools.map((t) => ({ server_id: id, name: t.name, description: t.description, input_schema: t.input_schema })),
          { onConflict: "server_id,name" },
        );
      if (error) throw new Error(error.message);
    }
    // Tools the server no longer offers are dropped.
    const { data: saved } = await supabase.from("mcp_tools").select("name").eq("server_id", id);
    const stale = (saved ?? []).map((t) => t.name).filter((n) => !tools.some((t) => t.name === n));
    if (stale.length) {
      const { error } = await supabase.from("mcp_tools").delete().eq("server_id", id).in("name", stale);
      if (error) throw new Error(error.message);
    }
    await supabase.from("mcp_servers").update({ status: "ok", last_error: null, tested_at }).eq("id", id);
    return NextResponse.json({ status: "ok", tools: tools.length });
  } catch (err) {
    const last_error = (err as Error).message.slice(0, 500);
    await supabase.from("mcp_servers").update({ status: "error", last_error, tested_at }).eq("id", id);
    return NextResponse.json({ status: "error", error: last_error }, { status: 502 });
  }
}

export const POST = guarded(handlePost);

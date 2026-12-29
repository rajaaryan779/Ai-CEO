import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { isMcpEnvName } from "@/lib/mcp/env-names";
import { Departments, firstBusinessId } from "@/lib/mcp/servers";
import { guarded } from "@/lib/auth/guard";

// Only MCP_ names: otherwise a saved server could be told to send the database key, or any other
// server secret, to an address of the user's choosing.
const envName = z.string().trim().refine(isMcpEnvName, { error: "env var names must start with MCP_, like MCP_WORDPRESS_TOKEN" });
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

// The url must be https, or plain http on this machine for development.
const isAllowedUrl = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  } catch {
    return false;
  }
};

const ServerSchema = z
  .object({
    name: z.string().trim().regex(/^[a-z][a-z0-9-]{0,31}$/, { error: "name: lowercase letters, digits and dashes, starting with a letter" }),
    departments: Departments,
    transport: z.enum(["http", "stdio"], { error: "pick a connection type" }),
    auth: z.enum(["none", "oauth"]).default("none"),
    url: z.preprocess(blankToUndefined, z.string().trim().max(500).refine(isAllowedUrl, { error: "url must be https, or http://localhost for development" }).optional()),
    command: z.preprocess(blankToUndefined, z.string().trim().max(200).optional()),
    args: z.array(z.string().max(500)).max(30).default([]),
    token_env: z.preprocess(blankToUndefined, envName.optional()),
    // header name -> env var name
    headers: z.record(z.string().regex(/^[A-Za-z0-9-]{1,64}$/, { error: "header names are letters, digits and dashes" }), envName).default({}),
    env_vars: z.array(envName).max(20).default([]),
    publishes: z.boolean().default(false),
  })
  .superRefine((s, ctx) => {
    if (s.transport === "http" && !s.url) ctx.addIssue({ code: "custom", message: "an http server needs a url" });
    if (s.transport === "stdio" && !s.command) ctx.addIssue({ code: "custom", message: "a local (stdio) server needs a command" });
    // A stdio server runs a command on this machine: only in local development.
    if (s.transport === "stdio" && process.env.NODE_ENV === "production") {
      ctx.addIssue({ code: "custom", message: "local (stdio) servers are for development only; use an http server" });
    }
  });

// POST adds an MCP server. Secrets stay in .env.local: only env var NAMES are saved.
async function handlePost(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "send the server settings as a JSON object" }, { status: 400 });
  }
  const parsed = ServerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  const businessId = await firstBusinessId();
  if (!businessId) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const s = parsed.data;
  const { data, error } = await getSupabase()
    .from("mcp_servers")
    .insert({
      business_id: businessId,
      name: s.name,
      departments: s.departments,
      transport: s.transport,
      auth: s.transport === "http" ? s.auth : "none",
      url: s.transport === "http" ? s.url : null,
      command: s.transport === "stdio" ? s.command : null,
      args: s.transport === "stdio" ? s.args : [],
      token_env: s.transport === "http" && s.auth === "none" ? (s.token_env ?? null) : null,
      headers: s.transport === "http" ? s.headers : {},
      env_vars: s.transport === "stdio" ? s.env_vars : [],
      publishes: s.publishes,
    })
    .select("id")
    .single();
  if (error) {
    const msg =
      error.code === "23505"
        ? `a server named "${s.name}" already exists`
        : /could not find the table/i.test(error.message)
          ? "MCP servers need migration 20261125100000_mcp_servers.sql; run it in the Supabase SQL editor"
          : /column|schema cache/i.test(error.message)
            ? "MCP servers need migration 20261126100000_mcp_oauth.sql; run it in the Supabase SQL editor"
            : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ id: data.id });
}

export const POST = guarded(handlePost);

// Server-only: talks to MCP servers with the official SDK. Secrets come from
// process.env by NAME at connect time and never leave this file: not logged,
// not returned, scrubbed from error messages.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { storedProvider } from "@/lib/mcp/oauth";
import { isMcpEnvName } from "@/lib/mcp/env-names";
import { guardedFetch } from "@/lib/net/outbound";

export type McpServer = {
  id: string;
  name: string;
  transport: "http" | "stdio";
  auth?: "none" | "oauth";
  url: string | null;
  command: string | null;
  args: string[];
  token_env: string | null;
  headers: Record<string, string>;
  env_vars: string[];
};

export type McpToolInfo = { name: string; description: string; input_schema: Record<string, unknown> };

const INFO = { name: "ai-ceo", version: "1.0.0" };
const TIMEOUT_MS = 20_000;

// Header name -> value, from the env var names saved on the server.
function headersFor(s: McpServer) {
  const h: Record<string, string> = {};
  const token = s.token_env && isMcpEnvName(s.token_env) ? process.env[s.token_env] : undefined;
  if (token) h.Authorization = `Bearer ${token}`;
  for (const [name, env] of Object.entries(s.headers ?? {})) {
    const v = isMcpEnvName(env) ? process.env[env] : undefined;
    if (v) h[name] = v;
  }
  return h;
}

function envFor(s: McpServer) {
  const env: Record<string, string> = {};
  for (const name of s.env_vars ?? []) {
    const v = isMcpEnvName(name) ? process.env[name] : undefined;
    if (v !== undefined) env[name] = v;
  }
  return env;
}

// Never let a secret ride out in an error message.
function scrub(err: unknown, secrets: string[]) {
  let msg = err instanceof Error ? err.message : String(err);
  for (const s of secrets) if (s.length >= 4) msg = msg.split(s).join("[hidden]");
  return new Error(msg.slice(0, 500));
}

// Connects, runs fn, always closes. One deadline covers connect and the call.
async function withClient<T>(s: McpServer, fn: (c: Client, opts: { signal: AbortSignal; timeout: number }) => Promise<T>) {
  const opts = { signal: AbortSignal.timeout(TIMEOUT_MS), timeout: TIMEOUT_MS };
  const headers = headersFor(s);
  const env = envFor(s);
  const secrets = [...Object.values(headers).map((v) => v.replace(/^Bearer /, "")), ...Object.values(env)];
  let client = new Client(INFO);
  try {
    if (s.transport === "stdio") {
      if (!s.command) throw new Error("no command set");
      // Runs a command on this machine: local development only.
      if (process.env.NODE_ENV === "production") throw new Error("local (stdio) servers are for development only");
      await client.connect(new StdioClientTransport({ command: s.command, args: s.args ?? [], env, stderr: "ignore" }), opts);
    } else {
      if (!s.url) throw new Error("no url set");
      const url = new URL(s.url);
      // Signed-in servers: the saved login, refreshed by the SDK when it expires.
      const authProvider = s.auth === "oauth" ? await storedProvider(s.id) : undefined;
      // Never signed in: say so, instead of the SDK falling into a machine-to-machine flow.
      if (authProvider && !authProvider.tokens()) throw new UnauthorizedError();
      try {
        await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers }, authProvider, fetch: guardedFetch }), opts);
      } catch (first) {
        if (first instanceof UnauthorizedError) throw first;
        // Older servers only speak HTTP+SSE.
        await client.close().catch(() => {});
        client = new Client(INFO);
        await client.connect(new SSEClientTransport(url, { requestInit: { headers }, authProvider, fetch: guardedFetch }), opts).catch(() => {
          throw first;
        });
      }
    }
    return await fn(client, opts);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw new Error(
        s.auth === "oauth"
          ? "not signed in, or the login expired: press Sign in on the Connections page"
          : "the server wants a login: set its token, or re-add it with OAuth sign-in",
      );
    }
    throw scrub(err, secrets);
  } finally {
    await client.close().catch(() => {});
  }
}

export function listTools(s: McpServer): Promise<McpToolInfo[]> {
  return withClient(s, async (client, opts) => {
    const tools: McpToolInfo[] = [];
    let cursor: string | undefined;
    // ponytail: 20 pages cap; a server with more tools than that is unusual.
    for (let page = 0; page < 20; page++) {
      const res = await client.listTools(cursor ? { cursor } : undefined, opts);
      for (const t of res.tools) {
        tools.push({ name: t.name, description: t.description ?? "", input_schema: t.inputSchema as Record<string, unknown> });
      }
      cursor = res.nextCursor;
      if (!cursor) break;
    }
    return tools;
  });
}

export function callTool(s: McpServer, name: string, args: Record<string, unknown>) {
  return withClient(s, async (client, opts) => {
    const res = await client.callTool({ name, arguments: args }, undefined, opts);
    return { isError: res.isError === true, content: (res.content ?? []) as unknown[] };
  });
}

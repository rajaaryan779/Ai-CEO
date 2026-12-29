// Requests to addresses that a signed-in user typed (model endpoints, MCP
// servers). Hosted, they may only reach the public internet over https, so they
// can't be used to read the server's own network or cloud metadata. Local
// development keeps localhost (Ollama, LM Studio, a test MCP server).
// Relative imports: lib/*.check.mjs files load this with plain node.
import { assertPublicHost, isPublicHttpsUrl } from "../intelligence/url-safety.ts";

export const outboundRestricted = (env: Record<string, string | undefined> = process.env) => env.NODE_ENV === "production";

export async function assertSafeOutbound(url: string | URL, restricted = outboundRestricted()): Promise<void> {
  if (!restricted) return;
  const raw = url.toString();
  if (!isPublicHttpsUrl(raw)) throw new Error("that address is not allowed: use a public https:// address");
  await assertPublicHost(new URL(raw).hostname);
}

// Same signature as fetch. Redirects are refused, because the next hop is unchecked.
export async function guardedFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const restricted = outboundRestricted();
  await assertSafeOutbound(input instanceof Request ? input.url : input, restricted);
  return fetch(input, restricted ? { ...init, redirect: "error" } : init);
}

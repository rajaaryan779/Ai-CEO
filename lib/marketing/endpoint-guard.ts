// Guards for caller-supplied LLM endpoint URLs: no SSRF into private networks,
// and a saved API key is only ever sent to the endpoint it was saved with.
// Pure (relative imports only) so endpoint-guard.check.mjs can run it directly.
import { assertPublicHost, isPublicHttpsUrl } from "../intelligence/url-safety.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// http(s)://localhost, 127.0.0.1 or [::1]: local model servers (Ollama, LM Studio).
export function isLocalDevUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password && LOCAL_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

// Why `raw` may not be fetched, or null when it may. Empty means "use the provider default".
// Local URLs are allowed only in development; anything else must be public https.
export async function endpointUrlError(
  raw: string | null | undefined,
  allowLocal = process.env.NODE_ENV === "development",
): Promise<string | null> {
  const url = (raw ?? "").trim();
  if (!url) return null;
  if (isLocalDevUrl(url)) return allowLocal ? null : "Local endpoint URLs are only allowed in development.";
  if (!isPublicHttpsUrl(url)) return "Endpoint URL must be a public https:// URL.";
  try {
    await assertPublicHost(new URL(url).hostname);
  } catch {
    return "Endpoint URL host does not resolve to a public address.";
  }
  return null;
}

// Compare endpoints ignoring trailing slashes, inference suffixes and host case.
export function normalizeEndpoint(raw: string | null | undefined): string {
  const trimmed = (raw ?? "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|completions|responses|messages|models)$/i, "")
    .replace(/\/+$/, "");
  try {
    const u = new URL(trimmed);
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return trimmed;
  }
}

export const STORED_KEY_ENDPOINT_ERROR =
  "A saved API key is only sent to its saved endpoint. Re-enter the API key to use a different endpoint URL.";

// A saved key may go to the saved endpoint, or (when none is requested) to the saved/default one.
export function storedKeyEndpointAllowed(requested: string | null | undefined, saved: string | null | undefined): boolean {
  if (!(requested ?? "").trim()) return true;
  return normalizeEndpoint(requested) === normalizeEndpoint(saved);
}

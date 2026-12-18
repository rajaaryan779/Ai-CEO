// SSRF-safe fetching for the Intelligence Bot, following claude-seo's
// scripts/url_safety.py (MIT): https only, no userinfo or encoded authority
// tricks, no IP-literal or metadata hosts, every DNS answer must be public, and
// every redirect hop is re-validated. Pinning the socket to the checked IP is
// not possible with fetch, so a fast DNS rebind between check and connect is
// the remaining (narrow) gap.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost", "ip6-localhost", "ip6-loopback", "metadata", "metadata.goog", "metadata.google.internal",
  "metadata.azure.com", "metadata.ec2.internal", "metadata.oraclecloud.com",
]);

export function isPublicHttpsUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || !u.hostname) return false;
  if (u.username || u.password) return false;
  const authority = raw.slice(raw.indexOf("//") + 2).split(/[/?#]/)[0];
  if (/[@%\\]/.test(authority)) return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTS.has(host)) return false;
  if (/\.(local|localhost|internal|lan|home|corp)$/.test(host)) return false;
  // No IP literals at all, including obfuscated forms (2130706433, 0x7f000001).
  if (host.startsWith("[") || isIP(host) || /^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$/i.test(host)) return false;
  return host.includes(".");
}

export function isPublicIp(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT (incl. Alibaba metadata)
    if (a === 192 && b === 0) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return false;
  if (/^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff")) return false;
  return isIP(v6) === 6;
}

export async function assertPublicHost(hostname: string): Promise<void> {
  const answers = await lookup(hostname, { all: true, verbatim: true });
  if (!answers.length) throw new Error(`could not resolve ${hostname}`);
  const bad = answers.find((a) => !isPublicIp(a.address));
  if (bad) throw new Error(`refusing ${hostname}: resolves to non-public address`);
}

export type SafeResponse = { url: string; status: number; headers: Headers; body: string; redirects: string[] };

async function readCapped(res: Response, maxBytes: number): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

type SafeFetchOpts = { headers?: Record<string, string>; timeoutMs?: number; maxBytes?: number; maxRedirects?: number };

// GET a public https URL, following at most `maxRedirects` validated hops.
export async function safeFetch(url: string, opts: SafeFetchOpts = {}): Promise<SafeResponse> {
  const res = await safeFetchBytes(url, opts);
  return { url: res.url, status: res.status, headers: res.headers, body: new TextDecoder("utf-8", { fatal: false }).decode(res.bytes), redirects: res.redirects };
}

// Same as safeFetch but returns the raw bytes (gzipped sitemaps, binary bodies).
export async function safeFetchBytes(
  url: string,
  opts: SafeFetchOpts = {},
): Promise<{ url: string; status: number; headers: Headers; bytes: Buffer; redirects: string[] }> {
  const maxRedirects = opts.maxRedirects ?? 5;
  const redirects: string[] = [];
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isPublicHttpsUrl(current)) throw new Error(`refusing non-public or non-https URL: ${current}`);
    await assertPublicHost(new URL(current).hostname);
    const res = await fetch(current, {
      headers: opts.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      redirects.push(current);
      current = new URL(res.headers.get("location")!, current).toString();
      continue;
    }
    const bytes = await readCapped(res, opts.maxBytes ?? 5 * 1024 * 1024);
    return { url: current, status: res.status, headers: res.headers, bytes, redirects };
  }
  throw new Error(`too many redirects from ${url}`);
}

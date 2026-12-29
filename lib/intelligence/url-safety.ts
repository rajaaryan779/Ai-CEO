// SSRF-safe fetching for the Intelligence Bot, following claude-seo's
// scripts/url_safety.py (MIT): https only, no userinfo or encoded authority
// tricks, no IP-literal or metadata hosts, every DNS answer must be public, and
// every redirect hop is re-validated. Pinning the socket to the checked IP is
// not possible with fetch, so a fast DNS rebind between check and connect is
// the remaining (narrow) gap.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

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

// Everything that is not the public internet. BlockList also matches the hex
// spelling of IPv4-mapped addresses (::ffff:7f00:1), which string checks miss.
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) PRIVATE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 32], ["2001:db8::", 32], ["2002::", 16],
  ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) PRIVATE.addSubnet(net, bits, "ipv6");

export function isPublicIp(ip: string): boolean {
  const family = isIP(ip);
  if (!family) return false;
  return !PRIVATE.check(ip, family === 4 ? "ipv4" : "ipv6");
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

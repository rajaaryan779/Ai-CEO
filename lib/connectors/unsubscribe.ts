// Pure helpers for newsletter recipients and unsubscribe links. No app imports,
// so lib/connectors/unsubscribe.check.mjs can run them with plain node.
import { createHmac, timingSafeEqual } from "node:crypto";

const norm = (email: string) => email.trim().toLowerCase();
const sig = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest();

// Token = base64url("business_id:email") + "." + base64url(HMAC-SHA256 of that
// string). The payload rides along so the link needs one query param.
export function signUnsubscribe(businessId: string, email: string, secret: string) {
  const payload = `${businessId}:${norm(email)}`;
  return `${Buffer.from(payload).toString("base64url")}.${sig(payload, secret).toString("base64url")}`;
}

export function verifyUnsubscribe(token: string, secret: string): { businessId: string; email: string } | null {
  const [p, s] = token.split(".");
  if (!p || !s || !secret) return null;
  const payload = Buffer.from(p, "base64url").toString();
  const given = Buffer.from(s, "base64url");
  const expected = sig(payload, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const at = payload.indexOf(":");
  if (at < 1) return null;
  return { businessId: payload.slice(0, at), email: payload.slice(at + 1) };
}

// Consented subscribers minus suppressions, case-insensitive, one email each.
export function newsletterRecipients<T extends { email: string; consented_at: string | null }>(
  subscribers: T[],
  suppressions: { email: string }[],
): T[] {
  const blocked = new Set(suppressions.map((s) => norm(s.email)));
  const seen = new Set<string>();
  return subscribers.filter((s) => {
    const e = norm(s.email);
    if (!s.consented_at || blocked.has(e) || seen.has(e)) return false;
    seen.add(e);
    return true;
  });
}

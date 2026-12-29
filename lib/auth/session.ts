// Signed session cookie for the founder and invited teammates. Pure node:crypto,
// no app imports, so lib/auth/auth.test.mjs runs it with plain node.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "aiceo_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MIN_SECRET_LENGTH = 32;

export type AuthEnv = Record<string, string | undefined>;

// ALLOWED_EMAILS is a comma or space separated list; only these people can sign in.
export function allowedEmails(env: AuthEnv): Set<string> {
  return new Set(
    (env.ALLOWED_EMAILS ?? "")
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)),
  );
}

export function isAllowedEmail(email: unknown, env: AuthEnv): boolean {
  return typeof email === "string" && allowedEmails(env).has(email.trim().toLowerCase());
}

// Without a long secret and at least one allowed email nobody gets in (fail closed).
// `npm run dev` with no sign-in settings works as it did before there was a sign-in.
// Never in a build, never hosted, and only for a request addressed to this computer
// (the Host header, which another website cannot set, so DNS rebinding gets nothing).
export function localOpen(env: AuthEnv, host: string | null | undefined): boolean {
  if (env.NODE_ENV !== "development" || env.NETLIFY || env.SITE_ID || env.AWS_LAMBDA_FUNCTION_NAME) return false;
  if (env.SESSION_SECRET || env.ALLOWED_EMAILS) return false;
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host ?? "");
}

export function authConfigured(env: AuthEnv): boolean {
  return (env.SESSION_SECRET ?? "").length >= MIN_SECRET_LENGTH && allowedEmails(env).size > 0;
}

const mac = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest();

export function signSession(email: string, secret: string, now = Date.now(), ttlMs = SESSION_TTL_MS): string {
  if (secret.length < MIN_SECRET_LENGTH) throw new Error("SESSION_SECRET must be at least 32 characters");
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), x: now + ttlMs })).toString("base64url");
  return `${payload}.${mac(payload, secret).toString("base64url")}`;
}

// Returns the signed-in email, or null. The allowlist is checked on every
// request, so removing someone from ALLOWED_EMAILS locks them out at once.
export function verifySession(token: unknown, env: AuthEnv, now = Date.now()): string | null {
  if (typeof token !== "string" || token.length > 2048 || !authConfigured(env)) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = mac(parts[0], env.SESSION_SECRET!);
  const given = Buffer.from(parts[1], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  // Reject a second spelling of the same signature (base64 has spare bits).
  if (given.toString("base64url") !== parts[1]) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(parts[0], "base64url").toString()) as { e?: unknown; x?: unknown };
    if (typeof x !== "number" || !Number.isFinite(x) || x <= now) return null;
    return isAllowedEmail(e, env) ? (e as string) : null;
  } catch {
    return null;
  }
}

export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return undefined;
}

export function sessionCookie(value: string, secure: boolean, maxAgeSeconds = SESSION_TTL_MS / 1000): string {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}

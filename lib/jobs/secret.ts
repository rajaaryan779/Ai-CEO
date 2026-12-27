// Shared secret between the app and its background function.
import { createHash, timingSafeEqual } from "node:crypto";

export function bearerMatches(header: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 32) return false;
  const given = /^Bearer (.+)$/.exec(header ?? "")?.[1];
  if (!given) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(given), digest(secret));
}

// Netlify (AWS Lambda) stops a request after a minute, so long work must move out.
export function isServerless(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.AWS_LAMBDA_FUNCTION_NAME || env.NETLIFY || env.SITE_ID);
}

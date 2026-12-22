// Turn Supabase's bare "Invalid API key" (a bad SUPABASE_SERVICE_ROLE_KEY) into a message
// the founder can act on; other messages pass through. `what` names what did succeed.
export function formatServiceRoleError(message: string, what = "Your credentials are fine"): string {
  if (/invalid api key|jwt/i.test(message)) {
    return `${what}, but SUPABASE_SERVICE_ROLE_KEY in .env.local was rejected by Supabase (${message}). Copy the valid service_role key from Supabase Dashboard → Project Settings → API, then restart the dev server.`;
  }
  return message;
}

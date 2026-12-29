import { createClient } from "@supabase/supabase-js";

// Server-only. Row level security is on for every table with no policies, so the
// public (anon) key can read nothing; the server uses the service role key after
// lib/auth has checked who is asking. Never import this from a client component.
export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

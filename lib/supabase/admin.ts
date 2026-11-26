import { createClient } from "@supabase/supabase-js";

// Server-only: the service role key bypasses row level security. Used for the one
// table that holds secrets (mcp_oauth); everything else keeps using getSupabase().
export function getServiceSupabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("OAuth sign-in needs SUPABASE_SERVICE_ROLE_KEY in .env.local (from `npx supabase status`)");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}

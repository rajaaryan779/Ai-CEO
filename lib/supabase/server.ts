import { createClient } from "@supabase/supabase-js";

// ponytail: anon key + no RLS is fine for the single-demo-business MVP.
// Add Supabase Auth + RLS (STEVE_PLAN.md 2.9) before this is multi-tenant.
export function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

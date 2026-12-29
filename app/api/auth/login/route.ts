import { createClient } from "@supabase/supabase-js";
import { guarded } from "@/lib/auth/guard";
import { createLimiter } from "@/lib/auth/rate-limit";
import { authConfigured, isAllowedEmail, sessionCookie, signSession } from "@/lib/auth/session";

const perAddress = createLimiter(10, 15 * 60 * 1000);
const perEmail = createLimiter(5, 15 * 60 * 1000);

const back = (request: Request, path: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: { Location: new URL(path, request.url).toString(), "Cache-Control": "no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) },
  });

// Checks the password with Supabase Auth, then issues our own signed cookie.
// Accounts are created by the owner in the Supabase dashboard; there is no sign-up.
async function login(request: Request) {
  if (!authConfigured(process.env)) return back(request, "/login?error=setup");
  const form = await request.formData().catch(() => null);
  const email = String(form?.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form?.get("password") ?? "").slice(0, 200);
  const address = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!perAddress(address) || !perEmail(email)) return back(request, "/login?error=wait");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return back(request, "/login?error=setup");

  // The same message for a wrong password and a person not on the list.
  if (!password || !isAllowedEmail(email, process.env)) return back(request, "/login?error=wrong");
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || data.user?.email?.toLowerCase() !== email || !data.user.email_confirmed_at) return back(request, "/login?error=wrong");

  const secure = new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production";
  return back(request, "/", sessionCookie(signSession(email, process.env.SESSION_SECRET!), secure));
}

export const POST = guarded(login);

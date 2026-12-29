import { guarded } from "@/lib/auth/guard";
import { sessionCookie } from "@/lib/auth/session";

async function logout(request: Request) {
  const secure = new URL(request.url).protocol === "https:" || process.env.NODE_ENV === "production";
  return new Response(null, {
    status: 303,
    headers: { Location: new URL("/login", request.url).toString(), "Set-Cookie": sessionCookie("", secure, 0), "Cache-Control": "no-store" },
  });
}

export const POST = guarded(logout);

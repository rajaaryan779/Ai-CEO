// Second check on every dashboard page, behind proxy.ts.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

export async function requirePageSession(): Promise<string> {
  const email = verifySession((await cookies()).get(SESSION_COOKIE)?.value, process.env);
  if (!email) redirect("/login");
  return email;
}

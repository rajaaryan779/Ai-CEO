// Second check on every dashboard page, behind proxy.ts.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { localOpen, SESSION_COOKIE, verifySession } from "@/lib/auth/session";

export async function requirePageSession(): Promise<string> {
  if (localOpen(process.env, (await headers()).get("host"))) return "local";
  const email = verifySession((await cookies()).get(SESSION_COOKIE)?.value, process.env);
  if (!email) redirect("/login");
  return email;
}

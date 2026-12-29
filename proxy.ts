// Every page and API route needs a signed-in, allowed person (see lib/auth/gate.ts).
import { NextResponse, type NextRequest } from "next/server";
import { deniedResponse, gateRequest } from "@/lib/auth/gate";

export function proxy(request: NextRequest) {
  // "Is the app up?" checks ask for "/" with HEAD, the desktop preview about every second.
  // Answer them here: they learn nothing, and rendering the home page runs a dozen queries.
  if (request.method === "HEAD" && request.nextUrl.pathname === "/") return new NextResponse(null, { status: 200 });
  const result = gateRequest(request, process.env);
  return result === "allow" ? NextResponse.next() : deniedResponse(result, request.url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

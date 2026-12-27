// Every page and API route needs a signed-in, allowed person (see lib/auth/gate.ts).
import { NextResponse, type NextRequest } from "next/server";
import { deniedResponse, gateRequest } from "@/lib/auth/gate";

export function proxy(request: NextRequest) {
  const result = gateRequest(request, process.env);
  return result === "allow" ? NextResponse.next() : deniedResponse(result, request.url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

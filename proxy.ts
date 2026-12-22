import { NextResponse, type NextRequest } from "next/server";

// "Is the app up?" checks ask for "/" with HEAD, the desktop preview about every second.
// Answer them here: rendering the home page for each one runs a dozen database queries.
export function proxy(request: NextRequest) {
  return request.method === "HEAD" ? new NextResponse(null, { status: 200 }) : NextResponse.next();
}

export const config = { matcher: "/" };

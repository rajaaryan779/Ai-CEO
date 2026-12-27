import { NextResponse } from "next/server";
import { finishSignIn } from "@/lib/mcp/oauth";
import { guarded } from "@/lib/auth/guard";

// The MCP server's login page sends the founder back here with ?code&state.
async function handleGet(request: Request) {
  const url = new URL(request.url);
  const back = (params: Record<string, string>) =>
    NextResponse.redirect(new URL(`/connections?${new URLSearchParams(params)}`, request.url));

  const denied = url.searchParams.get("error");
  if (denied) return back({ oauth_error: url.searchParams.get("error_description") ?? denied });
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return back({ oauth_error: "the login page sent back no code" });

  try {
    return back({ signed_in: await finishSignIn(state, code) });
  } catch (err) {
    return back({ oauth_error: (err as Error).message.slice(0, 200) });
  }
}

export const GET = guarded(handleGet);

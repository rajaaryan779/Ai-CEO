// Who may reach what. Used by proxy.ts for every request and by guarded() on
// every API route, so a route stays closed even if the proxy is not run.
import { authConfigured, localOpen, readCookie, SESSION_COOKIE, verifySession, type AuthEnv } from "./session.ts";

export type GateRequest = {
  pathname: string;
  method: string;
  cookie?: string | null;
  origin?: string | null;
  host?: string | null;
  fetchSite?: string | null;
  // The Host header itself, never a forwarded one: for localOpen only.
  localHost?: string | null;
};

export type GateResult = "allow" | "login" | "unauthorized" | "forbidden" | "unconfigured";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const clean = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

// A browser always sends Origin on a cross-site POST, so a mismatch means the
// request was made by another website using the visitor's cookie (CSRF).
export function sameOrigin(req: Pick<GateRequest, "origin" | "host" | "fetchSite">): boolean {
  if (req.fetchSite && req.fetchSite !== "same-origin" && req.fetchSite !== "none") return false;
  if (!req.origin || !req.host) return false;
  try {
    const url = new URL(req.origin);
    return (url.protocol === "https:" || url.protocol === "http:") && url.host.toLowerCase() === req.host.toLowerCase();
  } catch {
    return false;
  }
}

// The only paths a signed-out visitor can use. The two integrations stay closed
// until their own secret is set, and each route checks its signed token itself.
export function isPublicPath(pathname: string, method: string, env: AuthEnv): boolean {
  const path = clean(pathname);
  const read = method === "GET" || method === "HEAD";
  if (path === "/login") return read;
  if (path === "/api/auth/login") return method === "POST";
  if (path === "/api/unsubscribe") return Boolean(env.UNSUBSCRIBE_SECRET) && (read || method === "POST");
  if (path === "/api/ingest/kpis") return Boolean(env.INGEST_TOKEN) && method === "POST";
  return false;
}

export function gate(req: GateRequest, env: AuthEnv, now = Date.now()): GateResult {
  const method = req.method.toUpperCase();
  const path = clean(req.pathname);
  if (isPublicPath(path, method, env)) {
    // Stops another site from signing a visitor in to an account it controls.
    if (path === "/api/auth/login" && !sameOrigin(req)) return "forbidden";
    return "allow";
  }
  if (!authConfigured(env)) {
    if (!localOpen(env, req.localHost)) return "unconfigured";
    // A browser names the page that sent a write; another website's page is still refused.
    if (!SAFE_METHODS.has(method) && (req.origin || req.fetchSite) && !sameOrigin(req)) return "forbidden";
    return "allow";
  }
  const email = verifySession(readCookie(req.cookie, SESSION_COOKIE), env, now);
  if (!email) return path.startsWith("/api/") || !SAFE_METHODS.has(method) ? "unauthorized" : "login";
  if (!SAFE_METHODS.has(method) && !sameOrigin(req)) return "forbidden";
  return "allow";
}

export function gateRequest(request: Request, env: AuthEnv, now = Date.now()): GateResult {
  const h = request.headers;
  return gate(
    {
      pathname: new URL(request.url).pathname,
      method: request.method,
      cookie: h.get("cookie"),
      origin: h.get("origin"),
      host: h.get("x-forwarded-host") ?? h.get("host") ?? new URL(request.url).host,
      fetchSite: h.get("sec-fetch-site"),
      localHost: h.get("host") ?? new URL(request.url).host,
    },
    env,
    now,
  );
}

export function deniedResponse(result: Exclude<GateResult, "allow">, requestUrl: string): Response {
  if (result === "login") return Response.redirect(new URL("/login", requestUrl), 307);
  const [status, error] =
    result === "unauthorized"
      ? [401, "sign in first"]
      : result === "forbidden"
        ? [403, "request from another site refused"]
        : [503, "sign-in is not set up: set SESSION_SECRET and ALLOWED_EMAILS on the server"];
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

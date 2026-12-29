// Server-only: OAuth sign-in for hosted MCP servers, using the SDK's auth flow
// (discovery, dynamic client registration, PKCE, token refresh). Tokens live in
// mcp_oauth, which only the service role key can read.
import { randomBytes } from "node:crypto";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { guardedFetch } from "@/lib/net/outbound";

type Row = {
  server_id: string;
  redirect_uri: string | null;
  state: string | null;
  code_verifier: string | null;
  client_info: OAuthClientInformationMixed | null;
  tokens: OAuthTokens | null;
};

// interactive: a founder pressed "Sign in", so start a login. Otherwise (an agent
// run, a Test) a missing login just fails: it must not overwrite a sign-in in progress.
class StoredProvider implements OAuthClientProvider {
  authorizationUrl: URL | null = null;
  constructor(
    private row: Row,
    private interactive: boolean,
  ) {}

  private async save(patch: Partial<Row>) {
    Object.assign(this.row, patch);
    const { error } = await getServiceSupabase()
      .from("mcp_oauth")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("server_id", this.row.server_id);
    if (error) throw new Error(`could not save the sign-in: ${error.message}`);
  }

  get redirectUrl() {
    return this.row.redirect_uri ?? undefined;
  }
  get clientMetadata() {
    return {
      client_name: "Ai-CEO",
      redirect_uris: this.row.redirect_uri ? [this.row.redirect_uri] : [],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }
  state() {
    return this.row.state ?? "";
  }
  clientInformation() {
    return this.row.client_info ?? undefined;
  }
  saveClientInformation(info: OAuthClientInformationMixed) {
    return this.save({ client_info: info });
  }
  tokens() {
    return this.row.tokens ?? undefined;
  }
  saveTokens(tokens: OAuthTokens) {
    return this.save({ tokens });
  }
  async redirectToAuthorization(url: URL) {
    if (this.interactive) this.authorizationUrl = url;
  }
  async saveCodeVerifier(code_verifier: string) {
    if (this.interactive) await this.save({ code_verifier });
  }
  codeVerifier() {
    if (!this.row.code_verifier) throw new Error("no sign-in in progress; press Sign in again");
    return this.row.code_verifier;
  }
  invalidateCredentials(scope: "all" | "client" | "tokens" | "verifier" | "discovery") {
    if (scope === "all") return this.save({ client_info: null, tokens: null, code_verifier: null });
    if (scope === "client") return this.save({ client_info: null });
    if (scope === "tokens") return this.save({ tokens: null });
    if (scope === "verifier") return this.save({ code_verifier: null });
  }
}

async function rowFor(serverId: string) {
  const { data, error } = await getServiceSupabase().from("mcp_oauth").select("*").eq("server_id", serverId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Row | null;
}

// For connecting from an agent run or a Test: the saved login, refreshed when needed.
export async function storedProvider(serverId: string) {
  const row = await rowFor(serverId);
  return new StoredProvider(row ?? { server_id: serverId, redirect_uri: null, state: null, code_verifier: null, client_info: null, tokens: null }, false);
}

// "Sign in" pressed: returns the provider's login page to send the founder to,
// or null when the saved login still works.
export async function startSignIn(server: { id: string; url: string }, redirectUri: string) {
  const old = await rowFor(server.id);
  // A client registered for another callback address can't use this one.
  const sameCallback = old?.redirect_uri === redirectUri;
  const row: Row = {
    server_id: server.id,
    redirect_uri: redirectUri,
    state: randomBytes(24).toString("hex"),
    code_verifier: null,
    client_info: sameCallback ? (old?.client_info ?? null) : null,
    tokens: old?.tokens ?? null,
  };
  const { error } = await getServiceSupabase().from("mcp_oauth").upsert({ ...row, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);

  const provider = new StoredProvider(row, true);
  const result = await auth(provider, { serverUrl: server.url, fetchFn: guardedFetch });
  // The browser is sent to this address, so it must be a web page, never javascript: or data:.
  const login = provider.authorizationUrl;
  if (result === "REDIRECT" && login && login.protocol !== "https:" && login.protocol !== "http:") throw new Error("the server sent an invalid login address");
  return result === "REDIRECT" ? login?.toString() ?? null : null;
}

// The provider sent the founder back with ?code&state: swap the code for tokens.
export async function finishSignIn(state: string, code: string) {
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.from("mcp_oauth").select("*").eq("state", state).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("this sign-in link expired or was already used; press Sign in again");
  const row = data as Row;
  const { data: server } = await supabase.from("mcp_servers").select("name, url").eq("id", row.server_id).maybeSingle();
  if (!server?.url) throw new Error("that server no longer exists");

  await auth(new StoredProvider(row, false), { serverUrl: server.url, authorizationCode: code, fetchFn: guardedFetch });
  await supabase.from("mcp_oauth").update({ state: null, code_verifier: null }).eq("server_id", row.server_id);
  // An old "not signed in" error no longer applies.
  await supabase.from("mcp_servers").update({ status: "untested", last_error: null }).eq("id", row.server_id);
  return server.name as string;
}

// Which of these servers have a saved login (for the Connections page).
export async function signedInServers(ids: string[]) {
  if (!ids.length || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Set<string>();
  const { data } = await getServiceSupabase().from("mcp_oauth").select("server_id").in("server_id", ids).not("tokens", "is", null);
  return new Set((data ?? []).map((r) => r.server_id as string));
}

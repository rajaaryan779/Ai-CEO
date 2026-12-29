// Which API key and endpoint a model discover/test request may use. A key typed in
// the request goes to the requested (SSRF-checked) endpoint; a SAVED key (bot_id
// lookup, or a masked placeholder) only ever goes to its saved endpoint or the
// provider default — never to a caller-chosen URL.
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-endpoints";
import { getLocalSecret } from "@/lib/agents/local-store";
import { endpointUrlError, STORED_KEY_ENDPOINT_ERROR, storedKeyEndpointAllowed } from "@/lib/marketing/endpoint-guard";
import type { SecretProvider } from "@/lib/marketing/model-discovery";

type SavedSecret = { provider: string; apiKey: string; masked: string; endpointUrl: string };

export type RequestKey =
  | { ok: true; apiKey: string; endpointUrl: string; stored: boolean }
  | { ok: false; status: number; error: string };

async function loadSavedSecret(botId: string): Promise<SavedSecret | null> {
  const business = await getPrimaryBusiness().catch(() => null);
  if (!business) return null;
  const lookupId = normalizeSecretLookupKey(botId);
  try {
    const { data } = await getServiceSupabase()
      .from("bot_secrets")
      .select("provider, api_key_secret, api_key_masked, endpoint_url")
      .eq("business_id", business.id)
      .eq("bot_id", lookupId)
      .maybeSingle();
    if (data?.api_key_secret) {
      return {
        provider: String(data.provider ?? "anthropic"),
        apiKey: String(data.api_key_secret),
        masked: String(data.api_key_masked ?? ""),
        endpointUrl: String(data.endpoint_url ?? ""),
      };
    }
  } catch {
    // service role key missing or invalid; fall back to the local store
  }
  const local = getLocalSecret(business.id, lookupId);
  return local?.api_key_secret
    ? { provider: local.provider, apiKey: local.api_key_secret, masked: local.api_key_masked, endpointUrl: local.endpoint_url ?? "" }
    : null;
}

export async function resolveRequestKey(input: {
  provider: SecretProvider;
  apiKey?: string;
  endpointUrl?: string;
  botId?: string;
}): Promise<RequestKey> {
  const requested = (input.endpointUrl ?? "").trim();
  const saved = input.botId ? await loadSavedSecret(input.botId) : null;
  const savedForProvider = saved && saved.provider === input.provider ? saved : null;
  let typedKey = (input.apiKey ?? "").trim();
  if (typedKey.includes("****") || (saved && typedKey === saved.masked)) typedKey = "";

  if (typedKey || !savedForProvider) {
    // The caller's own key (or no key): any endpoint that passes the SSRF check.
    // A custom endpoint left blank reuses the saved one, which is safe for a typed key.
    const endpointUrl = requested || (input.provider === "custom" ? savedForProvider?.endpointUrl ?? "" : "");
    const ssrf = await endpointUrlError(endpointUrl);
    if (ssrf) return { ok: false, status: 400, error: ssrf };
    return { ok: true, apiKey: typedKey, endpointUrl, stored: false };
  }

  if (!storedKeyEndpointAllowed(requested, savedForProvider.endpointUrl)) {
    return { ok: false, status: 400, error: STORED_KEY_ENDPOINT_ERROR };
  }
  const ssrf = await endpointUrlError(savedForProvider.endpointUrl);
  if (ssrf) return { ok: false, status: 400, error: `Saved endpoint rejected: ${ssrf}` };
  return { ok: true, apiKey: savedForProvider.apiKey, endpointUrl: savedForProvider.endpointUrl, stored: true };
}

import { getServiceSupabase } from "@/lib/supabase/admin";
import { getLocalSecret } from "@/lib/agents/local-store";
import { chatEndpointFor, normalizeSecretLookupKey } from "@/lib/agents/llm-endpoints";
import type { SecretProvider } from "@/lib/marketing/model-discovery";

export type StoredSecret = {
  provider: SecretProvider | null;
  apiKey: string;
  endpointUrl: string | null;
};

/**
 * Loads an agent's saved API key, with the provider and endpoint it was saved with.
 * Tries Supabase (service role) first, then the local fallback store.
 */
export async function loadStoredSecret(businessId: string, agentOrBotId: string): Promise<StoredSecret | null> {
  const lookupId = normalizeSecretLookupKey(agentOrBotId);
  try {
    const svc = getServiceSupabase();
    const { data } = await svc
      .from("bot_secrets")
      .select("provider, api_key_secret, endpoint_url")
      .eq("business_id", businessId)
      .eq("bot_id", lookupId)
      .maybeSingle();
    if (data?.api_key_secret) {
      return {
        provider: (data.provider as SecretProvider | null) ?? null,
        apiKey: String(data.api_key_secret),
        endpointUrl: (data.endpoint_url as string | null) ?? null,
      };
    }
  } catch {
    // service role key missing or invalid; fall back to local store
  }
  const local = getLocalSecret(businessId, lookupId);
  if (local?.api_key_secret) {
    return {
      provider: (local.provider as SecretProvider | null) ?? null,
      apiKey: local.api_key_secret,
      endpointUrl: local.endpoint_url ?? null,
    };
  }
  return null;
}

/**
 * A saved key may only be sent to the provider and endpoint it was saved with.
 * Anything else (a different endpoint in a request body, or an endpoint written to
 * marketing_bot_configs) could send the key to a server that is not the provider.
 */
export function checkStoredKeyTarget(
  stored: StoredSecret,
  provider: SecretProvider,
  requestedEndpoint?: string | null,
): { ok: true; endpointUrl: string } | { ok: false; error: string } {
  if (stored.provider && stored.provider !== provider) {
    return {
      ok: false,
      error: `The saved key is for ${stored.provider}. Enter the API key again to use it with ${provider}.`,
    };
  }
  const savedEndpoint = (stored.endpointUrl ?? "").trim();
  const wanted = (requestedEndpoint ?? "").trim();
  if (wanted && chatEndpointFor(provider, wanted) !== chatEndpointFor(provider, savedEndpoint)) {
    return {
      ok: false,
      error: "The saved key can only be sent to the endpoint it was saved with. Enter the API key again to use a different endpoint.",
    };
  }
  return { ok: true, endpointUrl: savedEndpoint };
}

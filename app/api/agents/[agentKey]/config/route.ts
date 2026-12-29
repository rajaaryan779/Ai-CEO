import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { resolveAgentChat } from "@/lib/agents/chat";
import { normalizeSecretLookupKey, resolveAgentModelConfig } from "@/lib/agents/llm-adapter";
import { endpointUrlError, STORED_KEY_ENDPOINT_ERROR, storedKeyEndpointAllowed } from "@/lib/marketing/endpoint-guard";
import { getLocalSecret, patchLocalSecretMeta } from "@/lib/agents/local-store";
import { BotConfigPatchSchema } from "@/lib/marketing/schemas";
import { guarded } from "@/lib/auth/guard";

type SecretMeta = { provider: string; api_key_masked: string; endpoint_url: string | null };

async function loadSecretMeta(businessId: string, lookupId: string): Promise<SecretMeta | null> {
  try {
    const svc = getServiceSupabase();
    const { data: sec } = await svc
      .from("bot_secrets")
      .select("provider, api_key_masked, endpoint_url")
      .eq("business_id", businessId)
      .eq("bot_id", lookupId)
      .maybeSingle();
    if (sec) {
      return {
        provider: (sec.provider as string) ?? "anthropic",
        api_key_masked: sec.api_key_masked as string,
        endpoint_url: (sec.endpoint_url as string | null) ?? null,
      };
    }
  } catch {
    // ignore if service role is unavailable
  }
  const local = getLocalSecret(businessId, lookupId);
  return local ? { provider: local.provider, api_key_masked: local.api_key_masked, endpoint_url: local.endpoint_url } : null;
}

async function handleGet(_request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  // Report what the runtime will actually use (provider adapter + local-store model
  // when a key is saved), not just the marketing_bot_configs row.
  const [model, secret, { data: cfg }] = await Promise.all([
    resolveAgentModelConfig(business.id, resolved.agentKey),
    loadSecretMeta(business.id, lookupId),
    getSupabase()
      .from("marketing_bot_configs")
      .select("system_prompt_override")
      .eq("business_id", business.id)
      .eq("bot_id", lookupId)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    agentKey: resolved.agentKey,
    displayName: resolved.displayName,
    adapter_type: model.adapterType,
    model_tier: model.modelTier,
    model_id: model.modelId,
    endpoint_url: model.endpointUrl,
    system_prompt_override: (cfg?.system_prompt_override as string | null) ?? null,
    api_provider: secret?.provider ?? null,
    api_key_masked: secret?.api_key_masked ?? null,
  });
}

async function handlePatch(request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const parsed = BotConfigPatchSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid config" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  const { credit_cap_usd: _cap, credit_window: _win, ...fields } = parsed.data;
  // The runtime sends the saved key to this endpoint, so it may only be changed
  // together with the key (secret route), and must never point at a private host.
  if (fields.endpoint_url) {
    const ssrf = await endpointUrlError(fields.endpoint_url);
    if (ssrf) return NextResponse.json({ error: ssrf }, { status: 400 });
    const [secret, current] = await Promise.all([
      loadSecretMeta(business.id, lookupId),
      resolveAgentModelConfig(business.id, resolved.agentKey),
    ]);
    const unchanged =
      storedKeyEndpointAllowed(fields.endpoint_url, secret?.endpoint_url) ||
      storedKeyEndpointAllowed(fields.endpoint_url, current.endpointUrl);
    if (secret && !unchanged) return NextResponse.json({ error: STORED_KEY_ENDPOINT_ERROR }, { status: 400 });
  }
  patchLocalSecretMeta(business.id, lookupId, {
    ...(fields.model_id !== undefined ? { model_id: fields.model_id } : {}),
    ...(fields.adapter_type !== undefined ? { adapter_type: fields.adapter_type } : {}),
    ...(fields.endpoint_url !== undefined ? { endpoint_url: fields.endpoint_url } : {}),
  });
  const supabase = getSupabase();

  let { data, error } = await supabase
    .from("marketing_bot_configs")
    .upsert(
      {
        business_id: business.id,
        bot_id: lookupId,
        display_name: fields.display_name ?? resolved.displayName,
        role_summary: fields.role_summary ?? resolved.roleSummary,
        ...fields,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,bot_id" },
    )
    .select()
    .single();

  if (error && /model_id|endpoint_url|custom_headers|schema cache/i.test(error.message)) {
    const { model_id: _m, endpoint_url: _e, custom_headers: _h, ...safeFields } = fields;
    const retry = await supabase
      .from("marketing_bot_configs")
      .upsert(
        {
          business_id: business.id,
          bot_id: lookupId,
          display_name: safeFields.display_name ?? resolved.displayName,
          role_summary: safeFields.role_summary ?? resolved.roleSummary,
          ...safeFields,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "business_id,bot_id" },
      )
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ config: data });
}

export const GET = guarded(handleGet);
export const PATCH = guarded(handlePatch);

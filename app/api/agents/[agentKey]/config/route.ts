import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { resolveAgentChat } from "@/lib/agents/chat";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-adapter";
import { getLocalSecret, patchLocalSecretMeta } from "@/lib/agents/local-store";
import { BotConfigPatchSchema } from "@/lib/marketing/schemas";
import { guarded } from "@/lib/auth/guard";

async function handleGet(_request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  const supabase = getSupabase();
  const { data: cfg } = await supabase
    .from("marketing_bot_configs")
    .select("adapter_type, model_tier, model_id, endpoint_url, system_prompt_override")
    .eq("business_id", business.id)
    .eq("bot_id", lookupId)
    .maybeSingle();

  let secret: { provider: string; api_key_masked: string; endpoint_url: string | null } | null = null;
  try {
    const svc = getServiceSupabase();
    const { data: sec } = await svc
      .from("bot_secrets")
      .select("provider, api_key_masked, endpoint_url")
      .eq("business_id", business.id)
      .eq("bot_id", lookupId)
      .maybeSingle();
    if (sec) {
      secret = {
        provider: (sec.provider as string) ?? "anthropic",
        api_key_masked: sec.api_key_masked as string,
        endpoint_url: (sec.endpoint_url as string | null) ?? null,
      };
    }
  } catch {
    // ignore if service role is unavailable
  }

  if (!secret) {
    const local = getLocalSecret(business.id, lookupId);
    if (local) {
      secret = {
        provider: local.provider,
        api_key_masked: local.api_key_masked,
        endpoint_url: local.endpoint_url,
      };
    }
  }

  return NextResponse.json({
    agentKey: resolved.agentKey,
    displayName: resolved.displayName,
    adapter_type: (cfg?.adapter_type as string) ?? "claude_local",
    model_tier: (cfg?.model_tier as string) ?? "sonnet",
    model_id: (cfg?.model_id as string | null) ?? null,
    endpoint_url: (cfg?.endpoint_url as string | null) ?? secret?.endpoint_url ?? null,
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

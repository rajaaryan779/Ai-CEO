import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { resolveAgentChat } from "@/lib/agents/chat";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-adapter";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { deleteLocalSecret, setLocalSecret } from "@/lib/agents/local-store";
import { endpointUrlError } from "@/lib/marketing/endpoint-guard";
import { guarded } from "@/lib/auth/guard";

const SecretUpsertSchema = z.object({
  provider: z.enum(["anthropic", "openai", "openrouter", "gemini", "nvidia", "deepseek", "custom"]).default("anthropic"),
  api_key: z.string().trim().min(8, "API key must be at least 8 characters").max(500),
  endpoint_url: z.string().trim().max(500).optional(),
});

function maskApiKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 10) return `****${trimmed.slice(-4)}`;
  return `${trimmed.slice(0, 7)}...${trimmed.slice(-4)}`;
}

function formatSupabaseSecretError(message: string): string {
  if (/invalid api key/i.test(message)) {
    return "Your agent API key is fine, but SUPABASE_SERVICE_ROLE_KEY in .env.local was rejected by Supabase (401 Invalid API key). Copy the valid service_role key from Supabase Dashboard → Project Settings → API.";
  }
  return message;
}

async function handlePost(request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const parsed = SecretUpsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid secret payload" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  const api_key_masked = maskApiKey(parsed.data.api_key);
  const endpoint_url = parsed.data.endpoint_url?.trim() || null;
  // The key is sent to this endpoint on every call, so it must be a public host.
  const ssrf = endpoint_url ? await endpointUrlError(endpoint_url) : null;
  if (ssrf) return NextResponse.json({ error: ssrf }, { status: 400 });
  const nowIso = new Date().toISOString();
  let storage: "supabase" | "local" = "supabase";

  try {
    const svc = getServiceSupabase();
    let { error } = await svc.from("bot_secrets").upsert(
      {
        business_id: business.id,
        bot_id: lookupId,
        provider: parsed.data.provider,
        api_key_masked,
        api_key_secret: parsed.data.api_key,
        endpoint_url,
        updated_at: nowIso,
      },
      { onConflict: "business_id,bot_id" },
    );

    if (error && /endpoint_url/i.test(error.message)) {
      const retry = await svc.from("bot_secrets").upsert(
        {
          business_id: business.id,
          bot_id: lookupId,
          provider: parsed.data.provider,
          api_key_masked,
          api_key_secret: parsed.data.api_key,
          updated_at: nowIso,
        },
        { onConflict: "business_id,bot_id" },
      );
      error = retry.error;
    }

    if (error) {
      storage = "local";
      setLocalSecret(business.id, lookupId, {
        provider: parsed.data.provider,
        api_key_masked,
        api_key_secret: parsed.data.api_key,
        endpoint_url,
        updated_at: nowIso,
      });
    }
  } catch {
    storage = "local";
    setLocalSecret(business.id, lookupId, {
      provider: parsed.data.provider,
      api_key_masked,
      api_key_secret: parsed.data.api_key,
      endpoint_url,
      updated_at: nowIso,
    });
  }

  const discovery = await discoverModels({
    provider: parsed.data.provider,
    apiKey: parsed.data.api_key,
    endpointUrl: endpoint_url ?? undefined,
    forceRefresh: true,
  });

  return NextResponse.json({
    provider: parsed.data.provider,
    api_key_masked,
    endpoint_url,
    storage,
    discovery,
  });
}

async function handleDelete(_request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  deleteLocalSecret(business.id, lookupId);
  try {
    const svc = getServiceSupabase();
    await svc.from("bot_secrets").delete().eq("business_id", business.id).eq("bot_id", lookupId);
  } catch {
    // local delete already succeeded
  }
  return NextResponse.json({ deleted: true });
}

export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);

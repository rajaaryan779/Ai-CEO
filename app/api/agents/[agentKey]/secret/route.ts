import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { resolveAgentChat } from "@/lib/agents/chat";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-adapter";
import { discoverModels } from "@/lib/marketing/model-discovery";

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

export async function POST(request: Request, context: { params: Promise<{ agentKey: string }> }) {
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
  let svc;
  try {
    svc = getServiceSupabase();
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "SUPABASE_SERVICE_ROLE_KEY is required" },
      { status: 500 },
    );
  }

  const api_key_masked = maskApiKey(parsed.data.api_key);
  const endpoint_url = parsed.data.endpoint_url?.trim() || null;

  let { error } = await svc.from("bot_secrets").upsert(
    {
      business_id: business.id,
      bot_id: lookupId,
      provider: parsed.data.provider,
      api_key_masked,
      api_key_secret: parsed.data.api_key,
      endpoint_url,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "business_id,bot_id" },
  );

  // Backward-compat if migration 20261210010000 (endpoint_url column) hasn't been applied yet
  if (error && /endpoint_url/i.test(error.message)) {
    const retry = await svc.from("bot_secrets").upsert(
      {
        business_id: business.id,
        bot_id: lookupId,
        provider: parsed.data.provider,
        api_key_masked,
        api_key_secret: parsed.data.api_key,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id,bot_id" },
    );
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ error: formatSupabaseSecretError(error.message) }, { status: 500 });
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
    discovery,
  });
}

export async function DELETE(_request: Request, context: { params: Promise<{ agentKey: string }> }) {
  const { agentKey } = await context.params;
  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const resolved = await resolveAgentChat(business.id, agentKey);
  if (!resolved) return NextResponse.json({ error: "unknown agent" }, { status: 404 });

  const lookupId = normalizeSecretLookupKey(resolved.agentKey);
  try {
    const svc = getServiceSupabase();
    const { error } = await svc
      .from("bot_secrets")
      .delete()
      .eq("business_id", business.id)
      .eq("bot_id", lookupId);
    if (error) return NextResponse.json({ error: formatSupabaseSecretError(error.message) }, { status: 500 });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "SUPABASE_SERVICE_ROLE_KEY is required" },
      { status: 500 },
    );
  }
}

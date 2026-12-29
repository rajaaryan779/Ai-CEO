import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { discoverModels } from "@/lib/marketing/model-discovery";
import { deleteLocalSecret, setLocalSecret } from "@/lib/agents/local-store";
import { endpointUrlError } from "@/lib/marketing/endpoint-guard";
import { formatServiceRoleError } from "@/lib/agents/supabase-error";
import { guarded } from "@/lib/auth/guard";

const SecretUpsertSchema = z.object({
  provider: z.enum(["anthropic", "openai", "openrouter", "gemini", "nvidia", "deepseek", "custom"]).default("anthropic"),
  api_key: z.string().trim().min(8, "API key must be at least 8 characters").max(500),
  endpoint_url: z.string().trim().max(500).optional(),
});

function maskApiKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 10) {
    return `****${trimmed.slice(-4)}`;
  }
  return `${trimmed.slice(0, 7)}...${trimmed.slice(-4)}`;
}

async function handlePost(request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  const def = MARKETING_BOTS.find((b) => b.id === botId);
  if (!def) return NextResponse.json({ error: "unknown marketing bot" }, { status: 404 });

  const parsed = SecretUpsertSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid secret payload" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const api_key_masked = maskApiKey(parsed.data.api_key);
  const endpoint_url = parsed.data.endpoint_url?.trim() || null;
  const ssrf = await endpointUrlError(endpoint_url);
  if (ssrf) return NextResponse.json({ error: ssrf }, { status: 400 });
  const nowIso = new Date().toISOString();
  let storage: "supabase" | "local" = "supabase";
  let warning: string | undefined;

  try {
    const svc = getServiceSupabase();
    let { error } = await svc.from("bot_secrets").upsert(
      {
        business_id: business.id,
        bot_id: botId,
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
          bot_id: botId,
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
      warning = `Saved locally in .local-data instead. ${formatServiceRoleError(error.message, "Your bot API key is fine")}`;
      setLocalSecret(business.id, botId, {
        provider: parsed.data.provider,
        api_key_masked,
        api_key_secret: parsed.data.api_key,
        endpoint_url,
        updated_at: nowIso,
      });
    }
  } catch (err) {
    storage = "local";
    warning = `Saved locally in .local-data instead. ${formatServiceRoleError(err instanceof Error ? err.message : String(err), "Your bot API key is fine")}`;
    setLocalSecret(business.id, botId, {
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
    ...(warning ? { warning } : {}),
    discovery,
  });
}

async function handleDelete(_request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  const def = MARKETING_BOTS.find((b) => b.id === botId);
  if (!def) return NextResponse.json({ error: "unknown marketing bot" }, { status: 404 });

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  deleteLocalSecret(business.id, botId);
  try {
    const svc = getServiceSupabase();
    await svc.from("bot_secrets").delete().eq("business_id", business.id).eq("bot_id", botId);
  } catch {
    // local delete already succeeded
  }

  return NextResponse.json({ deleted: true });
}

export const POST = guarded(handlePost);
export const DELETE = guarded(handleDelete);

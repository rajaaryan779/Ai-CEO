import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { discoverModels, type SecretProvider } from "@/lib/marketing/model-discovery";
import { normalizeSecretLookupKey } from "@/lib/agents/llm-endpoints";
import { getLocalSecret, patchLocalSecretMeta } from "@/lib/agents/local-store";

const TestSchema = z.object({
  provider: z.enum(["anthropic", "openai", "openrouter", "gemini", "nvidia", "deepseek", "custom"]).default("anthropic"),
  api_key: z.string().trim().max(500).optional(),
  endpoint_url: z.string().trim().max(500).optional(),
  model_id: z.string().trim().max(160).optional(),
  bot_id: z.string().trim().max(60).optional(),
});

function chatUrlFor(provider: SecretProvider, endpointUrl: string): string {
  const clean = endpointUrl
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|completions|responses|messages|models)$/i, "");
  if (provider === "anthropic") return `${clean || "https://api.anthropic.com"}/v1/messages`;
  if (provider === "openrouter") return `${clean || "https://openrouter.ai/api/v1"}/chat/completions`;
  if (provider === "nvidia") return `${clean || "https://integrate.api.nvidia.com/v1"}/chat/completions`;
  if (provider === "deepseek") return `${clean || "https://api.deepseek.com"}/chat/completions`;
  if (provider === "openai") return `${clean || "https://api.openai.com"}/v1/chat/completions`;
  if (provider === "custom") return clean.endsWith("/v1") ? `${clean}/chat/completions` : `${clean}/v1/chat/completions`;
  return clean;
}

export async function POST(request: Request) {
  const parsed = TestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid test payload" }, { status: 400 });
  }

  let apiKey = parsed.data.api_key ?? "";
  let endpointUrl = parsed.data.endpoint_url ?? "";
  const { provider, model_id: modelId, bot_id: botId } = parsed.data;

  if ((!apiKey || (!endpointUrl && provider === "custom")) && botId) {
    try {
      const business = await getPrimaryBusiness();
      if (business) {
        const svc = getServiceSupabase();
        const { data } = await svc
          .from("bot_secrets")
          .select("api_key_secret, endpoint_url")
          .eq("business_id", business.id)
          .eq("bot_id", normalizeSecretLookupKey(botId))
          .maybeSingle();
        if (data) {
          if (!apiKey && data.api_key_secret) apiKey = String(data.api_key_secret);
          if (!endpointUrl && data.endpoint_url) endpointUrl = String(data.endpoint_url);
        }
      }
    } catch {
      // ignore if service role is unavailable
    }
    if (!apiKey || (!endpointUrl && provider === "custom")) {
      try {
        const business = await getPrimaryBusiness();
        if (business) {
          const local = getLocalSecret(business.id, normalizeSecretLookupKey(botId));
          if (local) {
            if (!apiKey) apiKey = local.api_key_secret;
            if (!endpointUrl && local.endpoint_url) endpointUrl = local.endpoint_url;
          }
        }
      } catch {
        // ignore
      }
    }
  }

  if (!apiKey && provider !== "custom") {
    return NextResponse.json({ ok: false, error: "Enter or save an API key first to test." }, { status: 400 });
  }

  const started = Date.now();
  const discovery = await discoverModels({
    provider,
    apiKey,
    endpointUrl: endpointUrl || undefined,
    forceRefresh: true,
  });

  if (!discovery.ok) {
    return NextResponse.json({
      ok: false,
      latency_ms: Date.now() - started,
      error: discovery.error ?? "Authentication or endpoint check failed.",
    });
  }

  // If a specific model_id is chosen and provider is non-Gemini, verify inference auth with a 1-token ping
  if (modelId && provider !== "gemini") {
    try {
      const targetUrl = chatUrlFor(provider, discovery.endpoint_url);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      let body: Record<string, unknown>;

      if (provider === "anthropic") {
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = "2023-06-01";
        body = { model: modelId, max_tokens: 1, messages: [{ role: "user", content: "ping" }] };
      } else {
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
        body = { model: modelId, max_tokens: 1, messages: [{ role: "user", content: "ping" }] };
      }

      const res = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8_000),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string }; message?: string };
        return NextResponse.json({
          ok: false,
          latency_ms: Date.now() - started,
          error: errJson.error?.message ?? errJson.message ?? `Model check returned HTTP ${res.status}`,
        });
      }
    } catch (err) {
      return NextResponse.json({
        ok: false,
        latency_ms: Date.now() - started,
        error: err instanceof Error ? err.message : "Model ping failed",
      });
    }
  }

  if (modelId && botId) {
    try {
      const business = await getPrimaryBusiness();
      if (business) {
        patchLocalSecretMeta(business.id, normalizeSecretLookupKey(botId), {
          model_id: modelId,
          endpoint_url: endpointUrl || undefined,
        });
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    ok: true,
    latency_ms: Date.now() - started,
    detail: modelId
      ? `Verified ${provider} API key & model "${modelId}" (${discovery.models.length} models available).`
      : `Verified ${provider} API key (${discovery.models.length} models fetched).`,
  });
}

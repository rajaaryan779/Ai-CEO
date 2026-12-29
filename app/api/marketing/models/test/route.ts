import { NextResponse } from "next/server";
import { z } from "zod";
import { guardedFetch } from "@/lib/net/outbound";
import { discoverModels, type SecretProvider } from "@/lib/marketing/model-discovery";
import { resolveRequestKey } from "@/lib/marketing/request-key";
import { providerErrorMessage } from "@/lib/agents/provider-error";
import { guarded } from "@/lib/auth/guard";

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

async function handlePost(request: Request) {
  const parsed = TestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid test payload" }, { status: 400 });
  }

  const { provider, model_id: modelId, bot_id: botId } = parsed.data;
  // A saved key (bot_id) is only sent to its saved endpoint; caller URLs are SSRF-checked.
  const key = await resolveRequestKey({ provider, apiKey: parsed.data.api_key, endpointUrl: parsed.data.endpoint_url, botId });
  if (!key.ok) return NextResponse.json({ ok: false, error: key.error }, { status: key.status });
  const { apiKey, endpointUrl } = key;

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

      const res = await guardedFetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8_000),
        redirect: "error",
      });

      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          latency_ms: Date.now() - started,
          error: providerErrorMessage(await res.json().catch(() => ({})), "Model check", res.status),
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

  return NextResponse.json({
    ok: true,
    latency_ms: Date.now() - started,
    detail: modelId
      ? `Verified ${provider} API key & model "${modelId}" (${discovery.models.length} models available).`
      : `Verified ${provider} API key (${discovery.models.length} models fetched).`,
  });
}

export const POST = guarded(handlePost);

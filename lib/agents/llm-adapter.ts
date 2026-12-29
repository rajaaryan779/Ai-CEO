import type { ZodType } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/supabase/admin";
import { generateJson as cliGenerateJson, generateText as cliGenerateText, type TokenUsage, type UsageCallback } from "@/lib/agents/claude-cli";
import { chatEndpointFor, normalizeSecretLookupKey } from "@/lib/agents/llm-endpoints";
import { getLocalSecret } from "@/lib/agents/local-store";
import { guardedFetch } from "@/lib/net/outbound";
import { estimateCostUsd } from "@/lib/agents/pricing";
import {
  buildAnthropicRequestBody,
  buildGeminiRequestBody,
  buildOpenAiCompatRequestBody,
  emptyUsage,
  mergeStreamUsage,
  type ChatTurn,
  type PromptPayload,
} from "@/lib/agents/prompt-cache";
import { discoverModels, type SecretProvider } from "@/lib/marketing/model-discovery";
import { endpointUrlError } from "@/lib/marketing/endpoint-guard";
import { providerErrorMessage } from "@/lib/agents/provider-error";
import { fetchWhenBusy } from "@/lib/agents/provider-retry";

export type { ChatTurn, PromptPayload };

export { chatEndpointFor, normalizeSecretLookupKey };

export type ResolvedAgentModel = {
  agentKey: string;
  adapterType: string;
  provider: SecretProvider;
  modelId: string | null;
  modelTier: "haiku" | "sonnet" | "opus";
  endpointUrl: string | null;
  apiKey: string | null;
  customHeaders: Record<string, string>;
  systemPromptOverride: string | null;
  timeoutSec: number;
};

const TIER_TO_ANTHROPIC: Record<"haiku" | "sonnet" | "opus", string> = {
  haiku: "claude-haiku-4-5-20251001",
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-6",
};

const DEFAULT_MODEL_BY_PROVIDER: Record<SecretProvider, string> = {
  anthropic: "claude-sonnet-4-6",
  openai: "gpt-4o-mini",
  openrouter: "openai/gpt-4o-mini",
  gemini: "gemini-2.5-flash",
  nvidia: "nvidia/nemotron-3.5-super-vl-120b-a12b",
  deepseek: "deepseek-chat",
  custom: "",
};

const PROVIDER_TO_ADAPTER: Record<SecretProvider, string> = {
  anthropic: "anthropic_api",
  openai: "openai_api",
  openrouter: "openrouter",
  gemini: "gemini_api",
  nvidia: "nvidia_api",
  deepseek: "deepseek_api",
  custom: "custom_http",
};

export async function resolveAgentModelConfig(businessId: string, agentKey: string): Promise<ResolvedAgentModel> {
  const lookupId = normalizeSecretLookupKey(agentKey);
  const supabase = getSupabase();

  const { data: cfg } = await supabase
    .from("marketing_bot_configs")
    .select("adapter_type, model_tier, model_id, endpoint_url, custom_headers, system_prompt_override, timeout_sec")
    .eq("business_id", businessId)
    .eq("bot_id", lookupId)
    .maybeSingle();

  let secretProvider: SecretProvider | null = null;
  let apiKey: string | null = null;
  let secretEndpoint: string | null = null;

  try {
    const svc = getServiceSupabase();
    const { data: sec } = await svc
      .from("bot_secrets")
      .select("provider, api_key_secret, endpoint_url")
      .eq("business_id", businessId)
      .eq("bot_id", lookupId)
      .maybeSingle();
    if (sec) {
      secretProvider = (sec.provider as SecretProvider) ?? null;
      apiKey = (sec.api_key_secret as string) ?? null;
      secretEndpoint = (sec.endpoint_url as string | null) ?? null;
    }
  } catch {
    // service role key missing or invalid; fall back to local store
  }

  let localModelId: string | null = null;
  let localAdapterType: string | null = null;
  const local = getLocalSecret(businessId, lookupId);
  if (local) {
    if (!apiKey) {
      secretProvider = (local.provider as SecretProvider) ?? null;
      apiKey = local.api_key_secret;
      secretEndpoint = local.endpoint_url;
    }
    localModelId = local.model_id ?? null;
    localAdapterType = local.adapter_type ?? null;
  }

  const rawAdapter = (cfg?.adapter_type as string) || localAdapterType || "claude_local";
  const provider: SecretProvider =
    secretProvider ??
    (rawAdapter === "openai_api"
      ? "openai"
      : rawAdapter === "openrouter"
        ? "openrouter"
        : rawAdapter === "gemini_api"
          ? "gemini"
          : rawAdapter === "nvidia_api"
            ? "nvidia"
            : rawAdapter === "deepseek_api"
              ? "deepseek"
              : rawAdapter === "custom_http"
                ? "custom"
                : "anthropic");

  // If a per-agent API key is saved, automatically use that provider's API adapter even if adapter_type was left at claude_local
  const adapterType =
    apiKey && rawAdapter === "claude_local" ? PROVIDER_TO_ADAPTER[provider] : rawAdapter;

  return {
    agentKey,
    adapterType,
    provider,
    modelId: (cfg?.model_id as string | null) ?? localModelId ?? null,
    modelTier: ((cfg?.model_tier as "haiku" | "sonnet" | "opus") ?? "sonnet"),
    // A saved key only goes to the endpoint it was saved with. marketing_bot_configs can be
    // written without the key, so its endpoint_url is used only when no key is saved.
    endpointUrl: apiKey ? secretEndpoint : ((cfg?.endpoint_url as string | null) ?? null),
    apiKey,
    customHeaders: ((cfg?.custom_headers as Record<string, string>) ?? {}),
    systemPromptOverride: (cfg?.system_prompt_override as string | null) ?? null,
    timeoutSec: Math.min(3600, Math.max(10, Number(cfg?.timeout_sec ?? 300))),
  };
}

async function callProviderPayload(
  cfg: ResolvedAgentModel,
  payload: PromptPayload,
): Promise<{ text: string; usage: TokenUsage; costUsd: number }> {
  const apiKey = cfg.apiKey?.trim() ?? "";
  const model = await resolveModelName(cfg, apiKey);
  const signal = AbortSignal.timeout(cfg.timeoutSec * 1000);

  if (cfg.provider === "gemini") {
    const base = chatEndpointFor("gemini", cfg.endpointUrl);
    const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWhenBusy(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildGeminiRequestBody(payload)),
      signal,
    });
    if (!res.ok) {
      throw new Error(providerErrorMessage(await res.json().catch(() => ({})), "Gemini", res.status));
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const usage = mergeStreamUsage("gemini", model, emptyUsage(model), json);
    return { text: text.trim(), costUsd: estimateCostUsd(model, usage), usage };
  }

  if (cfg.provider === "anthropic") {
    const url = chatEndpointFor("anthropic", cfg.endpointUrl);
    const res = await fetchWhenBusy(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(buildAnthropicRequestBody({ model, payload, stream: false })),
      signal,
    });
    if (!res.ok) {
      throw new Error(providerErrorMessage(await res.json().catch(() => ({})), "Anthropic", res.status));
    }
    const json = (await res.json()) as { content?: Array<{ text?: string }> };
    const text = json.content?.map((c) => c.text ?? "").join("") ?? "";
    const usage = mergeStreamUsage("anthropic", model, emptyUsage(model), json);
    return { text: text.trim(), costUsd: estimateCostUsd(model, usage), usage };
  }

  // OpenAI-compatible (openai, nvidia, deepseek, openrouter, custom)
  const url = chatEndpointFor(cfg.provider, cfg.endpointUrl);
  if (!url) throw new Error("Custom endpoint URL is missing");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...cfg.customHeaders,
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetchWhenBusy(url, {
    method: "POST",
    headers,
    body: JSON.stringify(
      buildOpenAiCompatRequestBody({ provider: cfg.provider, model, payload, stream: false }),
    ),
    signal,
  });
  if (!res.ok) {
    throw new Error(providerErrorMessage(await res.json().catch(() => ({})), cfg.provider, res.status, model));
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content ?? "";
  const usage = mergeStreamUsage(cfg.provider, model, emptyUsage(model), json);
  return { text: text.trim(), costUsd: estimateCostUsd(model, usage), usage };
}

async function callProviderText(
  cfg: ResolvedAgentModel,
  system: string,
  prompt: string,
): Promise<{ text: string; usage: TokenUsage; costUsd: number }> {
  return callProviderPayload(cfg, {
    staticSystem: system,
    messages: [{ role: "user", content: prompt }],
  });
}

export async function generateTextForAgent(
  cfg: ResolvedAgentModel | null,
  system: string,
  prompt: string,
  onUsage?: UsageCallback,
): Promise<string> {
  if (cfg && cfg.apiKey && cfg.adapterType !== "claude_local") {
    try {
      const res = await callProviderText(cfg, system, prompt);
      await onUsage?.(res.costUsd, res.usage);
      return res.text;
    } catch (err) {
      console.warn(`[llm-adapter] primary ${cfg.provider}/${cfg.modelId ?? cfg.modelTier} failed:`, err);
      throw err;
    }
  }
  try {
    return await cliGenerateText(system, prompt, onUsage, cfg?.modelTier);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/ENOENT/i.test(msg)) {
      throw new Error(
        `No API key configured for ${cfg?.agentKey ?? "this agent"} and local 'claude' CLI was not found. Save an API key & model in "Model & Per-Agent API Key" first.`,
      );
    }
    throw err;
  }
}

async function resolveModelName(cfg: ResolvedAgentModel, apiKey: string): Promise<string> {
  // Every provider call resolves the model first, so this also keeps a saved key
  // from being sent to a private/metadata endpoint saved through any route.
  const endpointError = await endpointUrlError(cfg.endpointUrl);
  if (endpointError) throw new Error(`${cfg.agentKey}: ${endpointError}`);
  let model = cfg.modelId?.trim() || "";
  if (!model && apiKey) {
    const discovered = await discoverModels({
      provider: cfg.provider,
      apiKey,
      endpointUrl: cfg.endpointUrl ?? undefined,
    });
    if (discovered.models.length > 0) model = discovered.models[0].id;
  }
  return (
    model ||
    (cfg.provider === "anthropic" ? TIER_TO_ANTHROPIC[cfg.modelTier] : DEFAULT_MODEL_BY_PROVIDER[cfg.provider]) ||
    "claude-sonnet-4-6"
  );
}

async function consumeSseLines(
  body: ReadableStream<Uint8Array>,
  onEvent: (dataLine: string) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload && payload !== "[DONE]") onEvent(payload);
    }
  }
  const tail = buffer.trim();
  if (tail.startsWith("data:")) {
    const payload = tail.slice(5).trim();
    if (payload && payload !== "[DONE]") onEvent(payload);
  }
}

export async function streamPayloadForAgent(
  cfg: ResolvedAgentModel | null,
  payload: PromptPayload,
  onDelta: (chunk: string) => void,
  onUsage?: UsageCallback,
): Promise<{ text: string; usage: TokenUsage }> {
  if (!cfg || !cfg.apiKey || cfg.adapterType === "claude_local") {
    const combinedPrompt = [
      payload.dynamicContext ?? "",
      ...payload.messages.map((m) => `${m.role === "user" ? "Founder" : "Assistant"}: ${m.content}`),
    ]
      .filter(Boolean)
      .join("\n\n");
    let capturedUsage = emptyUsage(null);
    const full = await generateTextForAgent(cfg, payload.staticSystem, combinedPrompt, async (cost, usage) => {
      capturedUsage = usage;
      await onUsage?.(cost, usage);
    });
    onDelta(full);
    return { text: full, usage: capturedUsage };
  }

  const apiKey = cfg.apiKey.trim();
  const model = await resolveModelName(cfg, apiKey);
  const signal = AbortSignal.timeout(cfg.timeoutSec * 1000);
  let fullText = "";
  let usage = emptyUsage(model);

  if (cfg.provider === "gemini") {
    const base = chatEndpointFor("gemini", cfg.endpointUrl);
    const url = `${base}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const res = await guardedFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildGeminiRequestBody(payload)),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(providerErrorMessage(await res.json().catch(() => ({})), "Gemini", res.status));
    }
    await consumeSseLines(res.body, (raw) => {
      try {
        const parsed = JSON.parse(raw) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        usage = mergeStreamUsage("gemini", model, usage, parsed);
        const text = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
        if (text) {
          fullText += text;
          onDelta(text);
        }
      } catch {
        // ignore partial JSON
      }
    });
    await onUsage?.(estimateCostUsd(model, usage), usage);
    return { text: fullText.trim(), usage };
  }

  if (cfg.provider === "anthropic") {
    const url = chatEndpointFor("anthropic", cfg.endpointUrl);
    const res = await guardedFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(buildAnthropicRequestBody({ model, payload, stream: true })),
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(providerErrorMessage(await res.json().catch(() => ({})), "Anthropic", res.status));
    }
    await consumeSseLines(res.body, (raw) => {
      try {
        const parsed = JSON.parse(raw) as { type?: string; delta?: { type?: string; text?: string } };
        usage = mergeStreamUsage("anthropic", model, usage, parsed);
        if (parsed.type === "content_block_delta" && parsed.delta?.text) {
          fullText += parsed.delta.text;
          onDelta(parsed.delta.text);
        }
      } catch {
        // ignore
      }
    });
    await onUsage?.(estimateCostUsd(model, usage), usage);
    return { text: fullText.trim(), usage };
  }

  // OpenAI-compatible SSE stream (nvidia, openai, deepseek, openrouter, custom)
  const url = chatEndpointFor(cfg.provider, cfg.endpointUrl);
  if (!url) throw new Error("Custom endpoint URL is missing");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...cfg.customHeaders,
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  let res = await guardedFetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(
      buildOpenAiCompatRequestBody({
        provider: cfg.provider,
        model,
        payload,
        stream: true,
        includeUsage: cfg.provider !== "custom",
      }),
    ),
    signal,
  });
  if (!res.ok && res.status === 400 && cfg.provider !== "custom") {
    // Some OpenAI-compatible proxies reject stream_options; retry cleanly without it
    res = await guardedFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(
        buildOpenAiCompatRequestBody({ provider: cfg.provider, model, payload, stream: true, includeUsage: false }),
      ),
      signal,
    });
  }
  if (!res.ok || !res.body) {
    throw new Error(providerErrorMessage(await res.json().catch(() => ({})), cfg.provider, res.status, model));
  }

  await consumeSseLines(res.body, (raw) => {
    try {
      const parsed = JSON.parse(raw) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      usage = mergeStreamUsage(cfg.provider, model, usage, parsed);
      const delta = parsed.choices?.[0]?.delta?.content ?? "";
      if (delta) {
        fullText += delta;
        onDelta(delta);
      }
    } catch {
      // ignore
    }
  });

  await onUsage?.(estimateCostUsd(model, usage), usage);
  return { text: fullText.trim(), usage };
}

export async function streamTextForAgent(
  cfg: ResolvedAgentModel | null,
  system: string,
  prompt: string,
  onDelta: (chunk: string) => void,
  onUsage?: UsageCallback,
): Promise<string> {
  const res = await streamPayloadForAgent(
    cfg,
    { staticSystem: system, messages: [{ role: "user", content: prompt }] },
    onDelta,
    onUsage,
  );
  return res.text;
}

export async function generateJsonForAgent<T>(
  cfg: ResolvedAgentModel | null,
  schema: ZodType<T>,
  system: string,
  prompt: string,
  onUsage?: UsageCallback,
): Promise<T> {
  if (cfg && cfg.apiKey && cfg.adapterType !== "claude_local") {
    const fullSystem = `${system}\n\nRespond with ONLY valid JSON (no markdown code fences, no commentary before or after).`;
    const res = await callProviderText(cfg, fullSystem, prompt);
    await onUsage?.(res.costUsd, res.usage);
    const cleaned = res.text.trim().replace(/^```(?:json)?/, "").replace(/```$/, "").trim();
    return schema.parse(JSON.parse(cleaned));
  }
  return cliGenerateJson(schema, system, prompt, onUsage, cfg?.modelTier);
}

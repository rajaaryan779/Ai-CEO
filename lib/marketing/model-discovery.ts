import { createHash } from "node:crypto";
import { guardedFetch } from "../net/outbound.ts";
import { endpointUrlError } from "./endpoint-guard.ts";

export type SecretProvider = "anthropic" | "openai" | "openrouter" | "gemini" | "nvidia" | "deepseek" | "custom";

export type DiscoveredModel = {
  id: string;
  label: string;
  context_window?: number;
};

export type ModelDiscoveryResult = {
  ok: boolean;
  provider: SecretProvider;
  endpoint_url: string;
  source: "live" | "cache" | "fallback";
  models: DiscoveredModel[];
  error?: string;
};

const CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 6_000;

export const FALLBACK_MODELS: Record<SecretProvider, DiscoveredModel[]> = {
  anthropic: [
    { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
    { id: "claude-opus-4-6", label: "Claude Opus 4.6" },
    { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5" },
  ],
  openai: [
    { id: "gpt-4.1", label: "GPT-4.1" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
    { id: "gpt-4o", label: "GPT-4o" },
    { id: "o3-mini", label: "o3-mini" },
  ],
  openrouter: [
    { id: "anthropic/claude-sonnet-4.6", label: "Anthropic: Claude Sonnet 4.6" },
    { id: "openai/gpt-4o", label: "OpenAI: GPT-4o" },
    { id: "google/gemini-2.5-pro", label: "Google: Gemini 2.5 Pro" },
    { id: "meta-llama/llama-3.3-70b-instruct", label: "Meta: Llama 3.3 70B" },
  ],
  gemini: [
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  ],
  nvidia: [
    // NVIDIA retires models often; keep only ones checked to answer.
    { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", label: "Nemotron 3.5 Super 120B" },
  ],
  deepseek: [
    { id: "deepseek-chat", label: "DeepSeek Chat (V3)" },
    { id: "deepseek-reasoner", label: "DeepSeek Reasoner (R1)" },
  ],
  custom: [],
};

const DEFAULT_BASE_URLS: Record<SecretProvider, string> = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com",
  openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com",
  nvidia: "https://integrate.api.nvidia.com/v1",
  deepseek: "https://api.deepseek.com",
  custom: "",
};

const cache = new Map<string, { expiresAt: number; models: DiscoveredModel[] }>();

function fingerprint(apiKey: string): string {
  const digest = createHash("sha256").update(apiKey).digest("base64url").slice(0, 16);
  return `${apiKey.length}:${digest}`;
}

export function validateEndpointUrl(raw?: string | null): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, url: "" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid endpoint URL" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Endpoint URL must use http:// or https://" };
  }
  return { ok: true, url: trimmed.replace(/\/+$/, "") };
}

export function dedupeModels(models: DiscoveredModel[]): DiscoveredModel[] {
  const seen = new Set<string>();
  const out: DiscoveredModel[] = [];
  for (const m of models) {
    const id = m.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label: m.label.trim() || id,
      ...(typeof m.context_window === "number" ? { context_window: m.context_window } : {}),
    });
  }
  return out;
}

export function buildDiscoveryUrls(provider: SecretProvider, baseUrl: string, apiKey: string): string[] {
  // Strip common inference suffixes so pasting .../v1/chat/completions or .../messages still resolves /models
  const clean = baseUrl
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|completions|responses|messages)$/i, "");
  if (provider === "gemini") {
    return [`${clean}/v1beta/models?key=${encodeURIComponent(apiKey)}`];
  }
  if (provider === "openrouter" || provider === "nvidia") {
    return clean.endsWith("/models") ? [clean] : clean.endsWith("/v1") ? [`${clean}/models`] : [`${clean}/v1/models`];
  }
  if (provider === "anthropic" || provider === "openai" || provider === "deepseek") {
    return clean.endsWith("/models") ? [clean] : clean.endsWith("/v1") ? [`${clean}/models`] : [`${clean}/v1/models`];
  }
  // Custom OpenAI-compatible endpoints (vLLM, Ollama, LiteLLM, LM Studio, etc.)
  if (clean.endsWith("/models")) return [clean];
  if (clean.endsWith("/v1")) return [`${clean}/models`];
  return [`${clean}/v1/models`, `${clean}/models`];
}

export function buildDiscoveryHeaders(
  provider: SecretProvider,
  apiKey: string,
  customHeaders?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (provider === "anthropic") {
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (provider !== "gemini" && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (customHeaders) {
    for (const [k, v] of Object.entries(customHeaders)) {
      if (k.trim() && v.trim()) headers[k.trim()] = v.trim();
    }
  }
  return headers;
}

export function parseModelsPayload(provider: SecretProvider, payload: unknown): DiscoveredModel[] {
  if (!payload) return [];
  const obj = typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : null;

  // Gemini format: { models: [{ name: "models/gemini-2.5-pro", displayName, inputTokenLimit }] }
  if (provider === "gemini" && obj && Array.isArray(obj.models)) {
    const models: DiscoveredModel[] = [];
    for (const item of obj.models) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const rawName = typeof r.name === "string" ? r.name : "";
      const id = rawName.replace(/^models\//, "").trim();
      if (!id) continue;
      const label = typeof r.displayName === "string" && r.displayName.trim() ? r.displayName.trim() : id;
      const ctx = typeof r.inputTokenLimit === "number" ? r.inputTokenLimit : undefined;
      models.push({ id, label, context_window: ctx });
    }
    return dedupeModels(models);
  }

  // OpenAI / Anthropic / OpenRouter / Ollama-compat: { data: [...] } or direct array [...]
  const list = Array.isArray(payload)
    ? payload
    : obj && Array.isArray(obj.data)
      ? obj.data
      : obj && Array.isArray(obj.models)
        ? obj.models
        : [];

  const models: DiscoveredModel[] = [];
  for (const item of list) {
    if (typeof item === "string" && item.trim()) {
      models.push({ id: item.trim(), label: item.trim() });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const rawId = typeof r.id === "string" ? r.id : typeof r.model === "string" ? r.model : typeof r.name === "string" ? r.name : "";
    const id = rawId.trim();
    if (!id) continue;
    const label =
      typeof r.display_name === "string" && r.display_name.trim()
        ? r.display_name.trim()
        : typeof r.name === "string" && r.name.trim()
          ? r.name.trim()
          : id;
    const ctx =
      typeof r.context_length === "number"
        ? r.context_length
        : typeof r.context_window === "number"
          ? r.context_window
          : undefined;
    models.push({ id, label, context_window: ctx });
  }
  return dedupeModels(models);
}

// The first model is used when an agent has a key but no model chosen. NVIDIA lists every model
// alphabetically, chat or not and some no longer served, so a known chat model goes first there.
export function mergeModels(provider: SecretProvider, live: DiscoveredModel[], known: DiscoveredModel[]): DiscoveredModel[] {
  if (provider === "custom") return live;
  if (provider !== "nvidia") return dedupeModels([...live, ...known]);
  return dedupeModels([...live.filter((m) => known.some((k) => k.id === m.id)), ...live]);
}

export async function discoverModels(input: {
  provider: SecretProvider;
  apiKey?: string;
  endpointUrl?: string;
  customHeaders?: Record<string, string>;
  forceRefresh?: boolean;
}): Promise<ModelDiscoveryResult> {
  const provider = input.provider;
  const apiKey = (input.apiKey ?? "").trim();
  const fallback = FALLBACK_MODELS[provider] ?? [];

  const urlCheck = validateEndpointUrl(input.endpointUrl);
  if (!urlCheck.ok) {
    return { ok: false, provider, endpoint_url: input.endpointUrl ?? "", source: "fallback", models: fallback, error: urlCheck.error };
  }

  const ssrfError = await endpointUrlError(urlCheck.url);
  if (ssrfError) {
    return { ok: false, provider, endpoint_url: urlCheck.url, source: "fallback", models: fallback, error: ssrfError };
  }

  const baseUrl = urlCheck.url || DEFAULT_BASE_URLS[provider];
  if (provider === "custom" && !baseUrl) {
    return {
      ok: false,
      provider,
      endpoint_url: "",
      source: "fallback",
      models: fallback,
      error: "Endpoint URL is required for custom endpoints",
    };
  }

  if (!apiKey && provider !== "custom") {
    return { ok: true, provider, endpoint_url: baseUrl, source: "fallback", models: fallback };
  }

  const cacheKey = `${provider}|${baseUrl}|${apiKey ? fingerprint(apiKey) : "nokey"}`;
  const now = Date.now();
  if (!input.forceRefresh) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > now) {
      return { ok: true, provider, endpoint_url: baseUrl, source: "cache", models: hit.models };
    }
  }

  const urls = buildDiscoveryUrls(provider, baseUrl, apiKey);
  const headers = buildDiscoveryHeaders(provider, apiKey, input.customHeaders);
  let lastError = "Unable to reach model endpoint";

  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      // redirect "error": a validated public host must not bounce the key to a private one.
      const res = await guardedFetch(url, { headers, signal: controller.signal, redirect: "error" });
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${new URL(url).pathname}`;
        if (res.status === 404 && urls.length > 1) continue;
        break;
      }
      const json = (await res.json()) as unknown;
      const parsed = parseModelsPayload(provider, json);
      if (parsed.length > 0) {
        const merged = mergeModels(provider, parsed, fallback);
        cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, models: merged });
        return { ok: true, provider, endpoint_url: baseUrl, source: "live", models: merged };
      }
      lastError = "Endpoint returned 0 models";
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Network error";
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, provider, endpoint_url: baseUrl, source: "fallback", models: fallback, error: lastError };
}

export function resetModelDiscoveryCache() {
  cache.clear();
}

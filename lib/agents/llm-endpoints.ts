import type { SecretProvider } from "@/lib/marketing/model-discovery";

export function normalizeSecretLookupKey(agentKey: string): string {
  if (agentKey.startsWith("marketing:")) return agentKey.slice("marketing:".length);
  return agentKey;
}

export function chatEndpointFor(provider: SecretProvider, endpointUrl?: string | null): string {
  const clean = (endpointUrl ?? "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|completions|responses|messages|models)$/i, "");
  switch (provider) {
    case "anthropic":
      return `${clean || "https://api.anthropic.com"}/v1/messages`;
    case "openrouter":
      return `${clean || "https://openrouter.ai/api/v1"}/chat/completions`;
    case "nvidia":
      return `${clean || "https://integrate.api.nvidia.com/v1"}/chat/completions`;
    case "deepseek":
      return `${clean || "https://api.deepseek.com"}/chat/completions`;
    case "openai":
      return `${clean || "https://api.openai.com"}/v1/chat/completions`;
    case "custom":
      if (!clean) return "";
      return clean.endsWith("/v1") ? `${clean}/chat/completions` : `${clean}/v1/chat/completions`;
    case "gemini":
      return clean || "https://generativelanguage.googleapis.com";
  }
}

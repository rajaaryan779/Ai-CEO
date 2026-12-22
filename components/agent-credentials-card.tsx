"use client";

import { useEffect, useState } from "react";
import { Cpu, KeyRound, RefreshCw, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type AdapterType =
  | "claude_local"
  | "anthropic_api"
  | "openai_api"
  | "openrouter"
  | "gemini_api"
  | "nvidia_api"
  | "deepseek_api"
  | "custom_http";
type SecretProvider = "anthropic" | "openai" | "openrouter" | "gemini" | "nvidia" | "deepseek" | "custom";
type BotModelTier = "haiku" | "sonnet" | "opus";

const ADAPTER_TO_PROVIDER: Record<AdapterType, SecretProvider> = {
  claude_local: "anthropic",
  anthropic_api: "anthropic",
  openai_api: "openai",
  openrouter: "openrouter",
  gemini_api: "gemini",
  nvidia_api: "nvidia",
  deepseek_api: "deepseek",
  custom_http: "custom",
};

const PROVIDER_TO_ADAPTER: Record<SecretProvider, AdapterType> = {
  anthropic: "anthropic_api",
  openai: "openai_api",
  openrouter: "openrouter",
  gemini: "gemini_api",
  nvidia: "nvidia_api",
  deepseek: "deepseek_api",
  custom: "custom_http",
};

export function AgentCredentialsCard({ agentKey, agentName }: { agentKey: string; agentName: string }) {
  const [adapterType, setAdapterType] = useState<AdapterType>("claude_local");
  const [modelTier, setModelTier] = useState<BotModelTier>("sonnet");
  const [modelId, setModelId] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [secretProvider, setSecretProvider] = useState<SecretProvider>("nvidia");
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [newApiKey, setNewApiKey] = useState("");
  const [models, setModels] = useState<Array<{ id: string; label: string }>>([]);
  const [discoverSource, setDiscoverSource] = useState<string | null>(null);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingSecret, setSavingSecret] = useState(false);
  const [testingSecret, setTestingSecret] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/agents/${encodeURIComponent(agentKey)}/config`)
      .then((r) => r.json())
      .then((d: Record<string, unknown>) => {
        if (typeof d.adapter_type === "string") setAdapterType(d.adapter_type as AdapterType);
        if (typeof d.model_tier === "string") setModelTier(d.model_tier as BotModelTier);
        if (typeof d.model_id === "string") setModelId(d.model_id);
        if (typeof d.endpoint_url === "string") setEndpointUrl(d.endpoint_url);
        if (typeof d.api_provider === "string") setSecretProvider(d.api_provider as SecretProvider);
        if (typeof d.api_key_masked === "string") setMaskedKey(d.api_key_masked);
      })
      .catch(() => {});
  }, [agentKey]);

  async function runDiscovery(forceRefresh = false) {
    if (secretProvider === "custom" && !endpointUrl.trim()) return;
    setDiscoverLoading(true);
    try {
      const res = await fetch("/api/marketing/models/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: secretProvider,
          api_key: newApiKey.trim() || undefined,
          endpoint_url: endpointUrl.trim() || undefined,
          bot_id: agentKey,
          force_refresh: forceRefresh,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        models?: Array<{ id: string; label: string }>;
        source?: string;
        error?: string;
      };
      if (Array.isArray(json.models)) {
        setModels(json.models);
        // Suggest the first model only when none is chosen yet; never replace a saved one
        // (the closure's modelId can be stale, so decide inside the updater).
        const first = json.models[0]?.id;
        if (first) setModelId((current) => current || first);
      }
      setDiscoverSource(json.source ?? null);
    } finally {
      setDiscoverLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if (newApiKey.trim().length >= 8 || (secretProvider === "custom" && endpointUrl.trim().length > 8) || maskedKey) {
        void runDiscovery(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secretProvider, newApiKey, endpointUrl, maskedKey]);

  async function handleTestKey() {
    setTestingSecret(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/marketing/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: secretProvider,
          api_key: newApiKey.trim() || undefined,
          endpoint_url: endpointUrl.trim() || undefined,
          model_id: modelId.trim() || undefined,
          bot_id: agentKey,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; detail?: string; latency_ms?: number; error?: string };
      if (!res.ok || !json.ok) setErrorMsg(json.error ?? "Test failed");
      else setStatusMsg(`${json.detail ?? "Verified"} (${json.latency_ms ?? 0}ms)`);
    } finally {
      setTestingSecret(false);
    }
  }

  async function handleSaveSecret() {
    if (newApiKey.trim().length < 8) return;
    setSavingSecret(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/secret`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: secretProvider,
          api_key: newApiKey.trim(),
          endpoint_url: endpointUrl.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { api_key_masked?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(json.error ?? "Failed to save API key");
        return;
      }
      setMaskedKey(json.api_key_masked ?? null);
      setNewApiKey("");
      setStatusMsg(`Saved per-agent API key for ${agentName}.`);
    } finally {
      setSavingSecret(false);
    }
  }

  async function handleDeleteSecret() {
    setSavingSecret(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/secret`, { method: "DELETE" });
      if (res.ok) {
        setMaskedKey(null);
        setStatusMsg("Removed per-agent key.");
      }
    } finally {
      setSavingSecret(false);
    }
  }

  async function handleSaveConfig() {
    setSavingConfig(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agentKey)}/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adapter_type: adapterType,
          model_tier: modelTier,
          model_id: modelId.trim() || null,
          endpoint_url: endpointUrl.trim() || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setErrorMsg(json.error ?? "Failed to save model config");
      else setStatusMsg(`Saved model settings for ${agentName}.`);
    } finally {
      setSavingConfig(false);
    }
  }

  return (
    <Card className="border-border/80">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Cpu className="size-4 text-primary" />
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">
            Model &amp; Per-Agent API Key — {agentName}
          </CardTitle>
        </div>
        {maskedKey ? (
          <Badge variant="outline" className="font-mono text-[11px] text-emerald-400">
            {secretProvider}: {maskedKey}
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-[11px]">
            Using workspace default
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground">Adapter Type</span>
            <select
              value={adapterType}
              onChange={(e) => {
                const next = e.target.value as AdapterType;
                setAdapterType(next);
                setSecretProvider(ADAPTER_TO_PROVIDER[next]);
              }}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
            >
              <option value="claude_local">Claude Code Local (claude_local)</option>
              <option value="anthropic_api">Claude (Anthropic API)</option>
              <option value="openai_api">OpenAI API</option>
              <option value="gemini_api">Google Gemini API</option>
              <option value="nvidia_api">NVIDIA NIM API</option>
              <option value="deepseek_api">DeepSeek API</option>
              <option value="openrouter">OpenRouter Gateway</option>
              <option value="custom_http">Custom Endpoint (OpenAI-Compatible)</option>
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                Active Model {discoverSource ? `(${models.length} ${discoverSource})` : ""}
              </span>
              <button
                type="button"
                onClick={() => void runDiscovery(true)}
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                <RefreshCw className={`size-3 ${discoverLoading ? "animate-spin" : ""}`} />
                Fetch
              </button>
            </div>
            <select
              value={modelId}
              onChange={(e) => {
                if (e.target.value) setModelId(e.target.value);
              }}
              className="rounded-lg border border-border bg-background px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
            >
              <option value="">{models.length > 0 ? "Select fetched model..." : "Enter key to fetch models"}</option>
              {modelId && !models.some((m) => m.id === modelId) && <option value={modelId}>{modelId} (saved)</option>}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(secretProvider === "custom" || adapterType === "custom_http") && (
          <input
            type="url"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="Custom Endpoint URL (e.g. https://integrate.api.nvidia.com/v1)"
            className="rounded-lg border border-border bg-background px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <KeyRound className="size-3.5 text-amber-400" />
          <select
            value={secretProvider}
            onChange={(e) => {
              const next = e.target.value as SecretProvider;
              setSecretProvider(next);
              setAdapterType(PROVIDER_TO_ADAPTER[next]);
            }}
            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
          >
            <option value="nvidia">NVIDIA NIM</option>
            <option value="gemini">Gemini</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Claude (Anthropic)</option>
            <option value="deepseek">DeepSeek</option>
            <option value="openrouter">OpenRouter</option>
            <option value="custom">Custom Endpoint</option>
          </select>
          <input
            type="password"
            name="agent-api-key"
            autoComplete="off"
            value={newApiKey}
            onChange={(e) => setNewApiKey(e.target.value)}
            placeholder="Paste API key — models auto-fetch"
            className="min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
          />
          <Button type="button" size="sm" variant="outline" disabled={testingSecret} onClick={handleTestKey}>
            {testingSecret ? "Testing..." : "Test Key"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={savingSecret || newApiKey.trim().length < 8}
            onClick={handleSaveSecret}
          >
            {savingSecret ? "Saving..." : "Save Key"}
          </Button>
          {maskedKey && (
            <Button type="button" size="sm" variant="ghost" onClick={handleDeleteSecret} className="text-destructive">
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">Fallback Tier:</span>
            <select
              value={modelTier}
              onChange={(e) => setModelTier(e.target.value as BotModelTier)}
              className="rounded border border-border bg-background px-2 py-1 text-xs outline-none focus:border-primary"
            >
              <option value="haiku">Haiku</option>
              <option value="sonnet">Sonnet</option>
              <option value="opus">Opus</option>
            </select>
          </label>
          <Button type="button" size="sm" disabled={savingConfig} onClick={handleSaveConfig} className="gap-1.5">
            <Save className="size-3.5" />
            {savingConfig ? "Saving..." : "Save Model Settings"}
          </Button>
        </div>

        {statusMsg && <p className="text-emerald-400">{statusMsg}</p>}
        {errorMsg && <p className="text-destructive">{errorMsg}</p>}
      </CardContent>
    </Card>
  );
}

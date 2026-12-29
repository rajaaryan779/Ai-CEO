"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Cpu,
  DollarSign,
  FileText,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentChatWorkspace } from "@/components/agent-chat-workspace";
import { ATTACH_CONTEXT_EVENT } from "@/components/chat-attach";
import { AgentAssetsPanel } from "@/components/agent-assets-panel";
import { KnowledgeBase } from "@/components/knowledge/knowledge-base";
import { IntelMonitorCard } from "@/components/marketing/intel-monitor-card";
import { BotWorkTab } from "@/components/marketing/bot-work-tab";
import { TOOL_FORMS } from "@/lib/marketing/tool-forms";
import { MARKETING_BOTS, type BotModelTier } from "@/lib/marketing/bots";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";
import { eventSummary } from "@/lib/event-summary";

const PUBLIC_SET = new Set(["publish_article", "publish_social_post", "send_newsletter", "reply_in_community"]);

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

const LOGIN_ERROR = /OAuth|log ?in|not authenticated|authentication|session expired|401/i;

type EnvRow = { key: string; value: string };

export function AgentDetailPage({
  bot,
  allBots,
  events,
  businessName,
  supervisor,
}: {
  bot: MergedMarketingBot;
  allBots: MergedMarketingBot[];
  events: Array<{
    id: string;
    type: string;
    agent: string;
    payload: Record<string, unknown>;
    created_at: string;
    task_id?: string | null;
  }>;
  businessName: string;
  supervisor: string | null;
}) {
  const router = useRouter();

  // Identity & Reporting
  const [enabled, setEnabled] = useState(bot.enabled);
  const [displayName, setDisplayName] = useState(bot.display_name);
  const [title, setTitle] = useState(bot.title);
  const [reportsTo, setReportsTo] = useState(bot.reports_to || "marketing");
  const [roleSummary, setRoleSummary] = useState(bot.role_summary);

  // Adapter & Model
  const [adapterType, setAdapterType] = useState<AdapterType>((bot.adapter_type as AdapterType) || "claude_local");
  const [modelTier, setModelTier] = useState<BotModelTier>(bot.model_tier);
  const [modelId, setModelId] = useState<string>(bot.model_id ?? "");
  const [endpointUrl, setEndpointUrl] = useState<string>(bot.endpoint_url ?? bot.api_endpoint_url ?? "");
  const [discoveredModels, setDiscoveredModels] = useState<Array<{ id: string; label: string; context_window?: number }>>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverSource, setDiscoverSource] = useState<"live" | "cache" | "fallback" | null>(null);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  // Separate Per-Agent API Key (stored in bot_secrets via service role)
  const [secretProvider, setSecretProvider] = useState<SecretProvider>(
    (bot.api_provider as SecretProvider) || "anthropic",
  );
  const [maskedKey, setMaskedKey] = useState<string | null>(bot.api_key_masked);
  const [newApiKey, setNewApiKey] = useState("");
  const [secretSaving, setSecretSaving] = useState(false);
  const [secretTesting, setSecretTesting] = useState(false);
  const [secretMessage, setSecretMessage] = useState<string | null>(null);
  const [secretError, setSecretError] = useState<string | null>(null);

  // Env Vars
  const [envRows, setEnvRows] = useState<EnvRow[]>(() =>
    Object.entries(bot.env_vars ?? {}).map(([key, value]) => ({ key, value: String(value ?? "") })),
  );

  // Markdown Instructions
  const [instructions, setInstructions] = useState(bot.system_prompt_override ?? "");

  // Run Policy & Heartbeat
  const [timeoutSec, setTimeoutSec] = useState(String(bot.timeout_sec ?? 300));
  const [graceSec, setGraceSec] = useState(String(bot.grace_sec ?? 15));
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(bot.heartbeat_enabled);
  const [heartbeatSec, setHeartbeatSec] = useState(String(bot.heartbeat_interval_sec ?? 3600));
  const [wakeOnDemand, setWakeOnDemand] = useState(bot.wake_on_demand);
  const [cooldownSec, setCooldownSec] = useState(String(bot.cooldown_sec ?? 60));
  const [maxConcurrent, setMaxConcurrent] = useState(String(bot.max_concurrent_runs ?? 2));
  const [continueAfterMaxTurn, setContinueAfterMaxTurn] = useState(bot.continue_after_max_turn);
  const [continuationAttempts, setContinuationAttempts] = useState(String(bot.continuation_attempts ?? 2));
  const [continuationDelaySec, setContinuationDelaySec] = useState(String(bot.continuation_delay_sec ?? 10));

  // Credit & Spend Cap
  const [creditCap, setCreditCap] = useState(
    bot.credit_cap_usd !== null && bot.credit_cap_usd !== undefined ? String(bot.credit_cap_usd) : "5",
  );
  const [creditWindow, setCreditWindow] = useState<"daily" | "calendar_month_utc" | "lifetime">(bot.credit_window);
  const [dailyBudget, setDailyBudget] = useState(String(bot.daily_budget_usd));

  // Tool Permissions
  const [toolMode, setToolMode] = useState<Record<string, "allowed" | "approval" | "blocked">>(() => {
    const map: Record<string, "allowed" | "approval" | "blocked"> = {};
    for (const t of bot.defaultTools) {
      if (bot.blocked_tools.includes(t)) map[t] = "blocked";
      else if (bot.approval_tools.includes(t) || PUBLIC_SET.has(t)) map[t] = "approval";
      else map[t] = "allowed";
    }
    return map;
  });

  // Handoff Targets
  const [handoffs, setHandoffs] = useState<string[]>(bot.handoff_targets);

  // Open on the work when the bot has tools to run by hand, else on its settings.
  const hasWork = bot.defaultTools.some((t) => TOOL_FORMS[t]);
  const [agentTab, setAgentTab] = useState<"work" | "workspace" | "chat" | "documents" | "media">(hasWork ? "work" : "workspace");

  useEffect(() => {
    const switchToChat = () => setAgentTab("chat");
    window.addEventListener(ATTACH_CONTEXT_EVENT, switchToChat);
    return () => window.removeEventListener(ATTACH_CONTEXT_EVENT, switchToChat);
  }, []);

  // Save state
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  async function runModelDiscovery(opts?: {
    provider?: SecretProvider;
    apiKey?: string;
    endpoint?: string;
    forceRefresh?: boolean;
  }) {
    const prov = opts?.provider ?? secretProvider;
    const ep = opts?.endpoint ?? endpointUrl;
    const key = opts?.apiKey ?? newApiKey;
    if (prov === "custom" && !ep.trim()) {
      setDiscoveredModels([]);
      setDiscoverSource(null);
      return;
    }
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const res = await fetch("/api/marketing/models/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: prov,
          api_key: key.trim() || undefined,
          endpoint_url: ep.trim() || undefined,
          bot_id: bot.id,
          force_refresh: opts?.forceRefresh ?? false,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        source?: "live" | "cache" | "fallback";
        models?: Array<{ id: string; label: string; context_window?: number }>;
        error?: string;
      };
      if (Array.isArray(json.models)) {
        setDiscoveredModels(json.models);
        if (!modelId && json.models.length > 0) {
          setModelId(json.models[0].id);
        }
      }
      setDiscoverSource(json.source ?? null);
      if (json.ok === false && json.error) {
        setDiscoverError(json.error);
      }
    } catch {
      setDiscoverError("Failed to fetch models");
    } finally {
      setDiscoverLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (newApiKey.trim().length >= 8 || (secretProvider === "custom" && endpointUrl.trim().length > 8)) {
        void runModelDiscovery();
      } else if (maskedKey) {
        void runModelDiscovery();
      }
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secretProvider, newApiKey, endpointUrl]);

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedAt(null);

    const allowed_tools = Object.entries(toolMode).filter(([, m]) => m === "allowed").map(([t]) => t);
    const approval_tools = Object.entries(toolMode).filter(([, m]) => m === "approval").map(([t]) => t);
    const blocked_tools = Object.entries(toolMode).filter(([, m]) => m === "blocked").map(([t]) => t);

    const env_vars: Record<string, string> = {};
    for (const row of envRows) {
      const k = row.key.trim();
      if (k) env_vars[k] = row.value;
    }

    const res = await fetch(`/api/marketing/bots/${bot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: displayName,
        title,
        reports_to: reportsTo,
        role_summary: roleSummary,
        adapter_type: adapterType,
        model_tier: modelTier,
        model_id: modelId.trim() || null,
        endpoint_url: endpointUrl.trim() || null,
        enabled,
        daily_budget_usd: Number(dailyBudget) || 0,
        credit_cap_usd: Number(creditCap) || 0,
        credit_window: creditWindow,
        heartbeat_enabled: heartbeatEnabled,
        heartbeat_interval_sec: Math.max(60, Number(heartbeatSec) || 3600),
        timeout_sec: Math.min(3600, Math.max(10, Number(timeoutSec) || 300)),
        grace_sec: Math.min(300, Math.max(0, Number(graceSec) || 15)),
        wake_on_demand: wakeOnDemand,
        cooldown_sec: Math.min(86400, Math.max(0, Number(cooldownSec) || 60)),
        max_concurrent_runs: Math.min(20, Math.max(1, Number(maxConcurrent) || 2)),
        continue_after_max_turn: continueAfterMaxTurn,
        continuation_attempts: Math.min(10, Math.max(0, Number(continuationAttempts) || 2)),
        continuation_delay_sec: Math.min(600, Math.max(0, Number(continuationDelaySec) || 10)),
        env_vars,
        system_prompt_override: instructions.trim() || null,
        allowed_tools,
        approval_tools,
        blocked_tools,
        handoff_targets: handoffs,
      }),
    });

    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setSaveError(json.error ?? "Failed to save agent configuration");
      return;
    }
    setSavedAt(new Date().toLocaleTimeString());
    router.refresh();
  }

  async function handleTestSecret() {
    setSecretTesting(true);
    setSecretError(null);
    setSecretMessage(null);
    try {
      const res = await fetch("/api/marketing/models/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: secretProvider,
          api_key: newApiKey.trim() || undefined,
          endpoint_url: endpointUrl.trim() || undefined,
          model_id: modelId.trim() || undefined,
          bot_id: bot.id,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        detail?: string;
        latency_ms?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setSecretError(json.error ?? "API key test failed");
      } else {
        setSecretMessage(`${json.detail ?? "Connection verified"} (${json.latency_ms ?? 0}ms)`);
      }
    } catch {
      setSecretError("Failed to test API key");
    } finally {
      setSecretTesting(false);
    }
  }

  async function handleSaveSecret() {
    if (!newApiKey.trim()) return;
    setSecretSaving(true);
    setSecretError(null);
    setSecretMessage(null);

    const res = await fetch(`/api/marketing/bots/${bot.id}/secret`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: secretProvider,
        api_key: newApiKey.trim(),
        endpoint_url: endpointUrl.trim() || undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSecretSaving(false);
    if (!res.ok) {
      setSecretError(json.error ?? "Failed to save API key");
      return;
    }
    setMaskedKey(json.api_key_masked ?? null);
    setNewApiKey("");
    if (json.discovery?.models && Array.isArray(json.discovery.models)) {
      setDiscoveredModels(json.discovery.models);
      setDiscoverSource(json.discovery.source ?? "live");
      if (!modelId && json.discovery.models.length > 0) {
        setModelId(json.discovery.models[0].id);
      }
      if (json.discovery.ok === false && json.discovery.error) {
        setDiscoverError(json.discovery.error);
      } else {
        setDiscoverError(null);
      }
    }
    setSecretMessage("Per-agent API key encrypted & saved server-side.");
    router.refresh();
  }

  async function handleDeleteSecret() {
    setSecretSaving(true);
    setSecretError(null);
    setSecretMessage(null);

    const res = await fetch(`/api/marketing/bots/${bot.id}/secret`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    setSecretSaving(false);
    if (!res.ok) {
      setSecretError(json.error ?? "Failed to remove API key");
      return;
    }
    setMaskedKey(null);
    setSecretMessage("Removed per-agent key. Falling back to workspace default.");
    router.refresh();
  }

  // Only this bot's events: tagged with its id, or belonging to one of its tasks.
  const botTaskIds = new Set(bot.task_ids);
  const displayEvents = events.filter((ev) => {
    const p = ev.payload ?? {};
    return (
      p.bot_id === bot.id ||
      p.to_bot === bot.id ||
      p.from_bot === bot.id ||
      (ev.task_id != null && botTaskIds.has(ev.task_id))
    );
  });

  // Newest first: is the last thing that happened with its model a login failure?
  const lastModelEvent = displayEvents.find((e) => e.type === "llm_call" || (e.type === "agent_error" && LOGIN_ERROR.test(JSON.stringify(e.payload))));
  const modelProblem =
    !bot.api_key_masked && lastModelEvent?.type === "agent_error"
      ? "The Claude login on this computer has expired. Run \"claude\" in a terminal and use /login, or give this bot its own API key in Settings."
      : null;

  const capNum = Number(creditCap) || 0;
  const spentPct = capNum > 0 ? Math.min(100, Math.round((bot.credit_spent_usd / capNum) * 100)) : 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:flex-nowrap">
            <Link
              href="/departments/marketing"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Marketing Office
            </Link>
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
              style={{ background: bot.color }}
            >
              <Bot className="size-5" />
            </span>
            <div className="min-w-0 basis-full sm:basis-auto">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight">{displayName}</h1>
                <Badge variant="outline" className="text-[11px]">
                  {bot.status}
                </Badge>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {bot.id}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {businessName} · {bot.deskZone} · {title} · Runs on {bot.effective_model}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {savedAt && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <Check className="size-3.5" /> Saved at {savedAt}
              </span>
            )}
            {saveError && <span className="text-xs text-destructive">{saveError}</span>}
            {agentTab === "workspace" && (
              <Button type="button" onClick={handleSaveAll} disabled={saving} className="gap-1.5">
                <Save className="size-3.5" />
                {saving ? "Saving..." : "Save Agent Settings"}
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="border-b border-border bg-card/40 px-6">
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto py-2 text-xs">
          {hasWork && (
            <button
              type="button"
              onClick={() => setAgentTab("work")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
                agentTab === "work"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Wrench className="size-3.5" />
              Work
            </button>
          )}
          <button
            type="button"
            onClick={() => setAgentTab("workspace")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
              agentTab === "workspace"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <Bot className="size-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => setAgentTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
              agentTab === "chat"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <MessageSquare className="size-3.5" />
            Chat
          </button>
          <button
            type="button"
            onClick={() => setAgentTab("documents")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
              agentTab === "documents"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <FileText className="size-3.5" />
            Documents
          </button>
          <button
            type="button"
            onClick={() => setAgentTab("media")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
              agentTab === "media"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <ImageIcon className="size-3.5" />
            Media
          </button>
        </div>
      </div>

      {agentTab === "work" && (
        <>
          <BotWorkTab botId={bot.id} tools={bot.defaultTools} modelProblem={modelProblem} onOpenSettings={() => setAgentTab("workspace")} />
          {bot.id === "intel" && (
            <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6">
              <IntelMonitorCard />
            </div>
          )}
        </>
      )}

      {agentTab === "chat" && (
        <div className="mx-auto max-w-7xl px-6 py-6">
          <AgentChatWorkspace agentKey={`marketing:${bot.id}`} agentName={bot.display_name} />
        </div>
      )}

      {agentTab === "documents" && (
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-6">
          <KnowledgeBase
            scope="agent"
            agentKey={`marketing:${bot.id}`}
            title={`${bot.name} knowledge base`}
            description="Private to this agent. It also reads the Marketing and company databases according to the department's knowledge scope."
          />
          <AgentAssetsPanel mode="documents" fixedAgentKey={`marketing:${bot.id}`} allowAskAgent />
        </div>
      )}

      {agentTab === "media" && (
        <div className="mx-auto max-w-7xl px-6 py-6">
          <AgentAssetsPanel mode="media" fixedAgentKey={`marketing:${bot.id}`} allowAskAgent />
        </div>
      )}

      <main className={agentTab === "workspace" ? "mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-3" : "hidden"}>
        {/* Left 2 Columns: Paperclip Configuration */}
        <form onSubmit={handleSaveAll} className="flex flex-col gap-6 lg:col-span-2">
          {/* 1. Identity & Reporting */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="size-4 text-primary" />
                <h2 className="text-sm font-semibold uppercase tracking-wide">Identity &amp; Reporting</h2>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span>{enabled ? "Agent Active" : "Paused"}</span>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Display Name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Title</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Reports To</span>
                <select
                  value={reportsTo}
                  onChange={(e) => setReportsTo(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
                >
                  <option value="marketing">
                    Marketing Lead{supervisor ? ` (${supervisor})` : ""}
                  </option>
                  <option value="ceo">AI CEO</option>
                  {allBots
                    .filter((b) => b.id !== bot.id)
                    .map((other) => (
                      <option key={other.id} value={other.id}>
                        {other.display_name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <label className="mt-4 flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Role Summary</span>
              <input
                value={roleSummary}
                onChange={(e) => setRoleSummary(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
          </section>

          {/* 2. Adapter, Model & Separate Per-Agent API Key + Env Vars */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Cpu className="size-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Adapter, Model &amp; Per-Agent Credentials
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-1">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Adapter Type</span>
                <select
                  value={adapterType}
                  onChange={(e) => {
                    const next = e.target.value as AdapterType;
                    setAdapterType(next);
                    setSecretProvider(ADAPTER_TO_PROVIDER[next]);
                  }}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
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
                <span className="text-[11px] text-muted-foreground">
                  Currently runs on: {bot.effective_model}
                </span>
              </label>
            </div>

            {/* Discovered Model Selector */}
            <div className="mt-4 rounded-lg border border-border bg-background/50 p-3">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Active Model ID
                  </span>
                  {discoverSource && (
                    <Badge variant="outline" className="text-[10px]">
                      {discoverSource === "live"
                        ? `${discoveredModels.length} live models`
                        : discoverSource === "cache"
                          ? `${discoveredModels.length} cached models`
                          : "fallback list"}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={discoverLoading}
                  onClick={() => void runModelDiscovery({ forceRefresh: true })}
                  className="h-7 gap-1 text-xs"
                >
                  <RefreshCw className={`size-3 ${discoverLoading ? "animate-spin" : ""}`} />
                  {discoverLoading ? "Fetching..." : "Fetch Models"}
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={discoveredModels.some((m) => m.id === modelId) ? modelId : ""}
                  onChange={(e) => {
                    if (e.target.value) setModelId(e.target.value);
                  }}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
                >
                  <option value="">
                    {discoveredModels.length > 0
                      ? "Select a fetched model..."
                      : "Enter API key or endpoint to fetch models"}
                  </option>
                  {discoveredModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                    </option>
                  ))}
                </select>
                <input
                  name="bot-model-id"
                  autoComplete="off"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  placeholder="Or type exact model ID (e.g. gpt-4.1)"
                  className="rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
                />
              </div>
              {discoverError && <p className="mt-1.5 text-[11px] text-amber-400">{discoverError}</p>}
            </div>

            {/* Separate Per-Agent API Key */}
            <div className="mt-5 rounded-lg border border-border bg-background/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="size-4 text-attention" />
                  <span className="text-xs font-semibold uppercase tracking-wide">Separate Per-Agent API Key</span>
                </div>
                {maskedKey ? (
                  <Badge variant="outline" className="font-mono text-[11px] text-emerald-400">
                    {secretProvider}: {maskedKey}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[11px]">
                    Using workspace default key
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Stored server-side only via service role (<code className="font-mono">bot_secrets</code>). Never
                returned unmasked to the browser.
              </p>

              <div className="mt-3 flex flex-col gap-2">
                {(secretProvider === "custom" || adapterType === "custom_http") && (
                  <input
                    type="url"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder="Custom Endpoint URL (e.g. https://api.your-llm.com/v1 or http://localhost:11434/v1)"
                    className="w-full rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={secretProvider}
                    onChange={(e) => {
                      const next = e.target.value as SecretProvider;
                      setSecretProvider(next);
                      setAdapterType(PROVIDER_TO_ADAPTER[next]);
                    }}
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-primary"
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
                    value={newApiKey}
                    onChange={(e) => setNewApiKey(e.target.value)}
                    placeholder="Paste API key — models auto-fetch automatically"
                    autoComplete="off"
                    className="min-w-[220px] flex-1 rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={secretTesting || secretSaving || (!newApiKey.trim() && !maskedKey && secretProvider !== "custom")}
                    onClick={handleTestSecret}
                  >
                    {secretTesting ? "Testing..." : "Test Key"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={secretSaving || newApiKey.trim().length < 8}
                    onClick={handleSaveSecret}
                  >
                    {secretSaving ? "Saving..." : "Save Key"}
                  </Button>
                  {maskedKey && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={secretSaving}
                      onClick={handleDeleteSecret}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              {secretMessage && <p className="mt-2 text-xs text-emerald-400">{secretMessage}</p>}
              {secretError && <p className="mt-2 text-xs text-destructive">{secretError}</p>}
            </div>

            {/* Separate Model Fallback (below primary model & API key) */}
            <div className="mt-4 rounded-lg border border-border bg-background/40 p-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Fallback Model Tier (used if primary model or API key is unavailable)
                </span>
                <select
                  value={modelTier}
                  onChange={(e) => setModelTier(e.target.value as BotModelTier)}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs outline-none focus:border-primary"
                >
                  <option value="haiku">Haiku (Fast / Low Cost)</option>
                  <option value="sonnet">Sonnet (Balanced)</option>
                  <option value="opus">Opus (Deep Strategy)</option>
                </select>
              </label>
            </div>

            {/* Env Vars Editor */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Environment Variables (env_vars)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEnvRows((prev) => [...prev, { key: "", value: "" }])}
                  className="h-7 gap-1 text-xs"
                >
                  <Plus className="size-3" /> Add Var
                </Button>
              </div>
              {envRows.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                  No per-agent environment variables configured.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {envRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        value={row.key}
                        onChange={(e) =>
                          setEnvRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                          )
                        }
                        placeholder="ENV_KEY"
                        className="w-1/3 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                      />
                      <input
                        value={row.value}
                        onChange={(e) =>
                          setEnvRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                          )
                        }
                        placeholder="value"
                        className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setEnvRows((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove env var"
                      >
                        <Trash2 className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 3. Markdown Agent Instructions */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-primary" />
                <h2 className="text-sm font-semibold uppercase tracking-wide">Agent Instructions (Markdown)</h2>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">{instructions.length} / 4000</span>
            </div>
            <textarea
              rows={9}
              maxLength={4000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={`# ${displayName} Operating Instructions\n\n- Always cite verified Claims Library IDs.\n- Respect channel frequency caps.`}
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-xs leading-relaxed outline-none focus:border-primary"
            />
          </section>

          {/* 4. Run Policy & Heartbeat */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Clock className="size-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wide">Run Policy &amp; Heartbeat</h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Timeout (sec)</span>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={timeoutSec}
                  onChange={(e) => setTimeoutSec(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Grace Period (sec)</span>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={graceSec}
                  onChange={(e) => setGraceSec(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Max Concurrent Runs</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxConcurrent}
                  onChange={(e) => setMaxConcurrent(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Heartbeat Interval (sec)</span>
                <input
                  type="number"
                  min={60}
                  max={86400}
                  value={heartbeatSec}
                  onChange={(e) => setHeartbeatSec(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Cooldown (sec)</span>
                <input
                  type="number"
                  min={0}
                  max={86400}
                  value={cooldownSec}
                  onChange={(e) => setCooldownSec(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={heartbeatEnabled}
                    onChange={(e) => setHeartbeatEnabled(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Auto Heartbeat
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={wakeOnDemand}
                    onChange={(e) => setWakeOnDemand(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Wake on Demand
                </label>
              </div>
            </div>

            <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={continueAfterMaxTurn}
                  onChange={(e) => setContinueAfterMaxTurn(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Continue After Max Turn
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Continuation Attempts</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={continuationAttempts}
                  onChange={(e) => setContinuationAttempts(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Continuation Delay (sec)</span>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={continuationDelaySec}
                  onChange={(e) => setContinuationDelaySec(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
            </div>
          </section>

          {/* 5. Credit & Spend Cap */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="size-4 text-primary" />
                <h2 className="text-sm font-semibold uppercase tracking-wide">Credit &amp; Spend Cap</h2>
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                Spent: ${bot.credit_spent_usd.toFixed(2)} {capNum > 0 ? `/ $${capNum.toFixed(2)} (${spentPct}%)` : ""}
              </span>
            </div>

            {capNum > 0 && (
              <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-background">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${spentPct}%` }}
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Credit Cap ($)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={creditCap}
                  onChange={(e) => setCreditCap(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Window</span>
                <select
                  value={creditWindow}
                  onChange={(e) => setCreditWindow(e.target.value as "daily" | "calendar_month_utc" | "lifetime")}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
                >
                  <option value="lifetime">Lifetime Credit ($X total)</option>
                  <option value="daily">Daily Cap</option>
                  <option value="calendar_month_utc">Monthly (UTC)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Soft Daily Budget ($)</span>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
                />
              </label>
            </div>
          </section>

          {/* 6. Tool Permissions & Handoffs */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Wrench className="size-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wide">Tool Permissions</h2>
            </div>

            {bot.defaultTools.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Orchestration &amp; analytics sub-agent (operates via scheduled workflows &amp; connectors).
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {bot.defaultTools.map((t) => {
                  const lockedPublic = PUBLIC_SET.has(t);
                  return (
                    <div key={t} className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs">{t}</code>
                        {lockedPublic && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-attention">
                            <ShieldAlert className="size-3" /> Public Gate
                          </span>
                        )}
                      </div>
                      <select
                        value={toolMode[t] ?? "allowed"}
                        onChange={(e) =>
                          setToolMode((prev) => ({
                            ...prev,
                            [t]: e.target.value as "allowed" | "approval" | "blocked",
                          }))
                        }
                        className="rounded border border-border bg-card px-2 py-1 text-xs"
                      >
                        {!lockedPublic && <option value="allowed">Allowed</option>}
                        <option value="approval">Require Approval</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-5 border-t border-border pt-4">
              <div className="mb-2 flex items-center gap-2">
                <GitBranch className="size-4 text-primary" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Handoff Targets
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {MARKETING_BOTS.filter((b) => b.id !== bot.id).map((other) => {
                  const checked = handoffs.includes(other.id);
                  return (
                    <label
                      key={other.id}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setHandoffs((prev) =>
                            e.target.checked ? [...prev, other.id] : prev.filter((x) => x !== other.id),
                          )
                        }
                        className="accent-primary"
                      />
                      {other.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </section>
        </form>

        {/* Right Column: Live Runs Log & Telemetry */}
        <aside className="flex flex-col gap-6">
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              <h2 className="text-sm font-semibold uppercase tracking-wide">Live Runs &amp; Queue</h2>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-border bg-background/70 p-2">
                <p className="text-base font-semibold tabular-nums">{bot.task_counts.running}</p>
                <p className="text-[10px] text-muted-foreground">Running</p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2">
                <p className="text-base font-semibold tabular-nums">{bot.task_counts.queued}</p>
                <p className="text-[10px] text-muted-foreground">Queued</p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2">
                <p className="text-base font-semibold tabular-nums text-attention">{bot.task_counts.awaiting}</p>
                <p className="text-[10px] text-muted-foreground">Awaiting</p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2">
                <p className="text-base font-semibold tabular-nums text-emerald-400">{bot.task_counts.done}</p>
                <p className="text-[10px] text-muted-foreground">Done</p>
              </div>
            </div>

            {bot.active_task && (
              <div className="mt-3 rounded-lg border border-primary/40 bg-primary/5 p-3 text-xs">
                <p className="font-semibold text-primary">Active Task</p>
                <p className="mt-1 text-foreground">{bot.active_task}</p>
              </div>
            )}

            <div className="mt-4 space-y-2 text-[11px] text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Inputs:</span> {bot.inputs}
              </p>
              <p>
                <span className="font-medium text-foreground">Outputs:</span> {bot.outputs}
              </p>
            </div>
          </section>

          <section className="flex-1 rounded-xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide">Live Runs Log</h2>
            {displayEvents.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No runs logged for this agent yet.
              </p>
            ) : (
              <div className="flex max-h-[680px] flex-col gap-2 overflow-y-auto pr-1">
                {displayEvents.slice(0, 20).map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-border bg-background/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {ev.type}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                    <details className="mt-1.5 text-[11px] text-muted-foreground">
                      <summary className="cursor-pointer text-foreground/90">
                        {eventSummary(ev.payload) || "No details"}
                      </summary>
                      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                        {JSON.stringify(ev.payload, null, 2)}
                      </pre>
                    </details>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </main>
    </div>
  );
}

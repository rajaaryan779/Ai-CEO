"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, ShieldAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MARKETING_BOTS, type BotModelTier } from "@/lib/marketing/bots";
import type { MergedMarketingBot } from "@/lib/marketing/workspace";

const PUBLIC_SET = new Set(["publish_article", "publish_social_post", "send_newsletter", "reply_in_community"]);

export function BotSettingsDrawer({
  bot,
  events = [],
  onClose,
}: {
  bot: MergedMarketingBot | null;
  events?: Array<{ id: string; type: string; payload: Record<string, unknown>; created_at: string }>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(bot?.display_name ?? "");
  const [roleSummary, setRoleSummary] = useState(bot?.role_summary ?? "");
  const [modelTier, setModelTier] = useState<BotModelTier>(bot?.model_tier ?? "sonnet");
  const [modelId, setModelId] = useState<string>(bot?.model_id ?? "");
  const [enabled, setEnabled] = useState(bot?.enabled ?? true);
  const [dailyBudget, setDailyBudget] = useState(String(bot?.daily_budget_usd ?? 1.5));
  const [creditCap, setCreditCap] = useState(bot?.credit_cap_usd !== null && bot?.credit_cap_usd !== undefined ? String(bot.credit_cap_usd) : "5");
  const [creditWindow, setCreditWindow] = useState<"daily" | "calendar_month_utc" | "lifetime">(bot?.credit_window ?? "lifetime");
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(bot?.heartbeat_enabled ?? false);
  const [heartbeatSec, setHeartbeatSec] = useState(String(bot?.heartbeat_interval_sec ?? 3600));
  const [maxRuns, setMaxRuns] = useState(String(bot?.max_concurrent_runs ?? 2));
  const [promptOverride, setPromptOverride] = useState(bot?.system_prompt_override ?? "");
  const [handoffs, setHandoffs] = useState<string[]>(bot?.handoff_targets ?? []);
  const [toolMode, setToolMode] = useState<Record<string, "allowed" | "approval" | "blocked">>(() => {
    const map: Record<string, "allowed" | "approval" | "blocked"> = {};
    for (const t of bot?.defaultTools ?? []) {
      if (bot?.blocked_tools.includes(t)) map[t] = "blocked";
      else if (bot?.approval_tools.includes(t) || PUBLIC_SET.has(t)) map[t] = "approval";
      else map[t] = "allowed";
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!bot) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!bot) return;
    setSaving(true);
    setError(null);

    const allowed_tools = Object.entries(toolMode).filter(([, m]) => m === "allowed").map(([t]) => t);
    const approval_tools = Object.entries(toolMode).filter(([, m]) => m === "approval").map(([t]) => t);
    const blocked_tools = Object.entries(toolMode).filter(([, m]) => m === "blocked").map(([t]) => t);

    const res = await fetch(`/api/marketing/bots/${bot.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: displayName,
        role_summary: roleSummary,
        model_tier: modelTier,
        model_id: modelId.trim() || null,
        enabled,
        daily_budget_usd: Number(dailyBudget) || 0,
        credit_cap_usd: Number(creditCap) || 0,
        credit_window: creditWindow,
        heartbeat_enabled: heartbeatEnabled,
        heartbeat_interval_sec: Number(heartbeatSec) || 3600,
        max_concurrent_runs: Number(maxRuns) || 2,
        system_prompt_override: promptOverride.trim() || null,
        allowed_tools,
        approval_tools,
        blocked_tools,
        handoff_targets: handoffs,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(json.error ?? "Failed to save bot configuration");
      return;
    }
    router.refresh();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full text-white" style={{ background: bot.color }}>
              <Bot className="size-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold">{bot.display_name}</h3>
                <Badge variant="outline" className="text-[11px]">{bot.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{bot.deskZone} · {bot.title}</p>
            </div>
          </div>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close bot settings">
            <X className="size-4" />
          </Button>
        </div>

        <Tabs defaultValue="config" className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-border px-5 py-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="config">Settings &amp; Credit Cap</TabsTrigger>
              <TabsTrigger value="runs">Live Runs &amp; Activity</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="runs" className="flex-1 overflow-y-auto px-5 py-4 text-xs">
            <p className="mb-3 text-muted-foreground">
              Paperclip-style live execution trace for {bot.display_name} ({bot.task_counts.running} running, {bot.task_counts.queued} queued, {bot.task_counts.done} done).
            </p>
            {events.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-muted-foreground">
                No recent runs logged yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {events.slice(0, 15).map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-border bg-background/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-mono text-[10px]">{ev.type}</Badge>
                      <span className="text-[10px] text-muted-foreground">{new Date(ev.created_at).toLocaleString()}</span>
                    </div>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[10px] text-muted-foreground">
                      {JSON.stringify(ev.payload).slice(0, 240)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="config" className="flex-1 overflow-hidden">
        <form onSubmit={handleSave} className="flex h-full flex-col gap-5 overflow-y-auto px-5 py-4 text-sm">
          <div className="flex items-center justify-between rounded-lg border border-border bg-background/70 px-3 py-2.5">
            <div>
              <p className="font-medium">Bot Active</p>
              <p className="text-xs text-muted-foreground">Pause or enable this specialized employee</p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-primary"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Display Name</span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Model Tier</span>
              <select
                value={modelTier}
                onChange={(e) => setModelTier(e.target.value as BotModelTier)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
              >
                <option value="haiku">Claude Haiku (Fast / Low Cost)</option>
                <option value="sonnet">Claude Sonnet (Balanced)</option>
                <option value="opus">Claude Opus (Deep Strategy)</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Active Model ID (optional override)</span>
            <input
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              placeholder="e.g. claude-sonnet-4-6 or gpt-4.1 (configured in full window)"
              className="rounded-lg border border-border bg-background px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Role Summary</span>
            <input
              value={roleSummary}
              onChange={(e) => setRoleSummary(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
            />
          </label>

          {/* Paperclip-style Credit / Spend Cap */}
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">Credit &amp; Spend Cap (Paperclip Policy)</p>
              <span className="text-xs tabular-nums text-muted-foreground">
                Spent: ${bot.credit_spent_usd.toFixed(2)}
              </span>
            </div>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Credit Limit ($)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={creditCap}
                  onChange={(e) => setCreditCap(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Window</span>
                <select
                  value={creditWindow}
                  onChange={(e) => setCreditWindow(e.target.value as "daily" | "calendar_month_utc" | "lifetime")}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 outline-none focus:border-primary"
                >
                  <option value="lifetime">Lifetime Credit ($X total)</option>
                  <option value="daily">Daily Cap</option>
                  <option value="calendar_month_utc">Monthly (UTC)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Soft Daily ($)</span>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Logs an incident at 80% and hard-stops execution at 100% until topped up.
            </p>
          </div>

          {/* Paperclip Run Policy / Heartbeat */}
          <div className="rounded-xl border border-border bg-background/60 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Run Policy &amp; Heartbeat</p>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={heartbeatEnabled}
                  onChange={(e) => setHeartbeatEnabled(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span className="text-xs">Auto Heartbeat</span>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Interval (sec)</span>
                <input
                  type="number"
                  min="60"
                  value={heartbeatSec}
                  onChange={(e) => setHeartbeatSec(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Max Concurrent</span>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={maxRuns}
                  onChange={(e) => setMaxRuns(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
            </div>
          </div>

          {/* Tool Permissions */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tool Permissions</p>
            {bot.defaultTools.length === 0 ? (
              <p className="text-xs text-muted-foreground">Orchestration &amp; analytics sub-agent (uses scheduled workflows &amp; connectors).</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {bot.defaultTools.map((t) => {
                  const lockedPublic = PUBLIC_SET.has(t);
                  return (
                    <div key={t} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5">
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
                        onChange={(e) => setToolMode((prev) => ({ ...prev, [t]: e.target.value as "allowed" | "approval" | "blocked" }))}
                        className="rounded border border-border bg-background px-2 py-1 text-xs"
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
          </div>

          {/* Handoff Targets */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Collaborates / Hands Off To</p>
            <div className="flex flex-wrap gap-2">
              {MARKETING_BOTS.filter((b) => b.id !== bot.id).map((other) => {
                const checked = handoffs.includes(other.id);
                return (
                  <label key={other.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setHandoffs((prev) => (e.target.checked ? [...prev, other.id] : prev.filter((x) => x !== other.id)))
                      }
                      className="accent-primary"
                    />
                    {other.name}
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">System Prompt Override (optional)</span>
            <textarea
              rows={3}
              value={promptOverride}
              onChange={(e) => setPromptOverride(e.target.value)}
              placeholder="Custom instructions appended to this bot's prompt..."
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
            />
          </label>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="mt-auto flex items-center justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Bot Settings"}
            </Button>
          </div>
        </form>
          </TabsContent>
        </Tabs>
      </aside>
    </div>
  );
}

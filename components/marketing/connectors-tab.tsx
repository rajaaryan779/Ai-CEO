"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Globe, KeyRound, Megaphone, Plug, Share2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CONNECTOR_SCHEMAS } from "@/lib/marketing/connector-schemas";

type DeptConn = {
  id: string;
  platform: string;
  category: string;
  account_label: string | null;
  status: string;
  config?: Record<string, unknown>;
};

const PLATFORM_CATALOG: Array<{
  platform: string;
  name: string;
  category: "social" | "cms" | "paid_ads" | "analytics" | "email" | "rag_mcp";
  hint: string;
  source: string;
}> = [
  { platform: "facebook", name: "Facebook Pages", category: "social", hint: "Meta Graph API (Page ID + System User Token)", source: "oliverames/meta-mcp-server (MIT)" },
  { platform: "instagram", name: "Instagram Business", category: "social", hint: "3-step container publish + Reels/Carousels", source: "oliverames/meta-mcp-server (MIT)" },
  { platform: "threads", name: "Threads", category: "social", hint: "Meta Threads Publishing API", source: "oliverames/meta-mcp-server (MIT)" },
  { platform: "youtube", name: "YouTube Data API v3", category: "social", hint: "OAuth 2.0 channel uploads & Shorts metadata", source: "Google YouTube v3" },
  { platform: "linkedin", name: "LinkedIn Pages & Profiles", category: "social", hint: "OAuth 2.0 + Posts/Documents PDF Carousels", source: "lib/connectors/linkedin.ts" },
  { platform: "x", name: "X (Twitter) API v2", category: "social", hint: "OAuth 2.0 PKCE + thread scheduling", source: "Direct X v2" },
  { platform: "tiktok_bluesky_mcp", name: "TikTok / Bluesky / Pinterest", category: "social", hint: "Optional Postiz MCP sidecar via /connections", source: "gitroomhq/postiz-app (MCP)" },
  { platform: "wordpress", name: "WordPress (REST + MCP)", category: "cms", hint: "Application Password or WordPress MCP Adapter", source: "lib/connectors/wordpress.ts" },
  { platform: "blogspot", name: "Blogspot / Google Blogger", category: "cms", hint: "Blogger API v3 (OAuth2 blogId)", source: "Google Blogger v3" },
  { platform: "custom_webhook", name: "Custom Website Webhook", category: "cms", hint: "HMAC-SHA256 signed POST for any custom site", source: "Signed Webhook" },
  { platform: "custom_llm_endpoint", name: "Custom LLM / Model Endpoint", category: "rag_mcp", hint: "Endpoint URL + API key with automatic model discovery", source: "OpenAI-Compatible" },
  { platform: "meta_ads", name: "Meta Ads Manager + CAPI", category: "paid_ads", hint: "Free direct Graph API + CAPI (separate ad cap)", source: "oliverames/meta-mcp-server (MIT)" },
  { platform: "ga4", name: "Google Analytics (GA4)", category: "analytics", hint: "GA4 Data API v1 + Measurement Protocol", source: "Google Analytics v1" },
  { platform: "gsc", name: "Google Search Console + CrUX", category: "analytics", hint: "Rankings, decay alerts & Core Web Vitals", source: "Google Search Console" },
  { platform: "resend", name: "Resend Newsletter & Email", category: "email", hint: "Batch broadcasts + 1-click unsubscribe", source: "lib/connectors/email.ts" },
];

export function ConnectorsTab({
  connections,
}: {
  connections: DeptConn[];
}) {
  const router = useRouter();
  const [modalPlatform, setModalPlatform] = useState<(typeof PLATFORM_CATALOG)[number] | null>(null);
  const [accountLabel, setAccountLabel] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<"live" | "dry_run" | "disconnect" | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [endpointModels, setEndpointModels] = useState<Array<{ id: string; label: string }>>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [discoveredChannels, setDiscoveredChannels] = useState<Array<{ id: string; title: string; handle?: string; subscribers?: string }>>([]);
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [allowAgentChannelPick, setAllowAgentChannelPick] = useState(true);
  const [fetchingChannels, setFetchingChannels] = useState(false);

  const byPlatform = new Map(connections.map((c) => [c.platform, c]));

  function openModal(p: (typeof PLATFORM_CATALOG)[number]) {
    const existing = byPlatform.get(p.platform);
    const schema = CONNECTOR_SCHEMAS[p.platform];
    const initial: Record<string, string> = {};
    if (schema) {
      for (const f of schema.fields) {
        const raw = existing?.config?.[f.key];
        initial[f.key] = typeof raw === "string" ? raw : "";
      }
    }
    setModalPlatform(p);
    setAccountLabel(existing?.account_label ?? "");
    setFieldValues(initial);
    setFeedback(null);
    setEndpointModels([]);
    const savedChannels = Array.isArray(existing?.config?.available_channels)
      ? (existing.config.available_channels as Array<{ id: string; title: string; handle?: string; subscribers?: string }>)
      : [];
    const savedSelected = Array.isArray(existing?.config?.selected_channel_ids)
      ? (existing.config.selected_channel_ids as string[])
      : [];
    setDiscoveredChannels(savedChannels);
    setSelectedChannelIds(savedSelected);
    setAllowAgentChannelPick(
      typeof existing?.config?.allow_agent_channel_selection === "boolean"
        ? existing.config.allow_agent_channel_selection
        : true,
    );
  }

  async function fetchPlatformChannels() {
    if (!modalPlatform) return;
    setFetchingChannels(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/marketing/connections/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: modalPlatform.platform, config: fieldValues }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        count?: number;
        channels?: Array<{ id: string; title: string; handle?: string; subscribers?: string }>;
        error?: string;
      };
      const channels = Array.isArray(json.channels) ? json.channels : [];
      setDiscoveredChannels(channels);
      if (json.ok) {
        if (channels.length > 0) {
          setSelectedChannelIds((prev) => (prev.length > 0 ? prev : channels.map((c) => c.id)));
          const idKey =
            modalPlatform.platform === "youtube"
              ? "channel_id"
              : modalPlatform.platform === "facebook"
                ? "page_id"
                : "ig_user_id";
          if (!fieldValues[idKey]) {
            setFieldValues((prev) => ({ ...prev, [idKey]: channels[0].id }));
          }
        }
        setFeedback({ kind: "ok", text: `Found ${channels.length} connected channel(s).` });
      } else if (json.error) {
        setFeedback({ kind: "err", text: json.error });
      }
    } catch {
      setFeedback({ kind: "err", text: "Failed to fetch connected channels." });
    } finally {
      setFetchingChannels(false);
    }
  }

  async function fetchCustomEndpointModels(urlOverride?: string, keyOverride?: string) {
    const endpoint_url = (urlOverride ?? fieldValues.endpoint_url ?? "").trim();
    const api_key = (keyOverride ?? fieldValues.api_key ?? "").trim();
    if (!endpoint_url) return;
    setFetchingModels(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/marketing/models/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "custom", endpoint_url, api_key, force_refresh: true }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        models?: Array<{ id: string; label: string }>;
        error?: string;
      };
      const models = Array.isArray(json.models) ? json.models : [];
      setEndpointModels(models);
      if (models.length > 0 && !fieldValues.default_model) {
        setFieldValues((prev) => ({ ...prev, default_model: models[0].id }));
      }
      if (json.ok && models.length > 0) {
        setFeedback({ kind: "ok", text: `Fetched ${models.length} models from endpoint.` });
      } else if (json.error) {
        setFeedback({ kind: "err", text: json.error });
      }
    } catch {
      setFeedback({ kind: "err", text: "Failed to fetch models from custom endpoint." });
    } finally {
      setFetchingModels(false);
    }
  }

  useEffect(() => {
    if (modalPlatform?.platform !== "custom_llm_endpoint") return;
    const ep = (fieldValues.endpoint_url ?? "").trim();
    const key = (fieldValues.api_key ?? "").trim();
    if (!ep.startsWith("http") || ep.length < 11 || key.length < 4) return;
    const timer = setTimeout(() => {
      void fetchCustomEndpointModels(ep, key);
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalPlatform?.platform, fieldValues.endpoint_url, fieldValues.api_key]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogOpen = modalPlatform !== null;
  useEffect(() => {
    if (!dialogOpen) return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialogOpen]);

  function closeModal() {
    setModalPlatform(null);
    setFeedback(null);
    setSubmitting(null);
  }

  async function testAndConnect(mode: "live" | "dry_run") {
    if (!modalPlatform) return;
    setSubmitting(mode);
    setFeedback(null);

    try {
      const res = await fetch("/api/marketing/connections/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: modalPlatform.platform,
          category: modalPlatform.category,
          account_label: accountLabel.trim() || modalPlatform.name,
          mode,
          config: {
            ...fieldValues,
            ...(modalPlatform.platform === "youtube" ||
            modalPlatform.platform === "facebook" ||
            modalPlatform.platform === "instagram"
              ? {
                  selected_channel_ids: selectedChannelIds,
                  available_channels: discoveredChannels,
                  allow_agent_channel_selection: allowAgentChannelPick,
                }
              : {}),
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
      if (!res.ok) {
        setFeedback({ kind: "err", text: json.error ?? "Verification failed." });
        setSubmitting(null);
        return;
      }
      setFeedback({
        kind: "ok",
        text: json.detail ?? (mode === "live" ? "Connected & verified live!" : "Saved as dry-run."),
      });
      setSubmitting(null);
      router.refresh();
      setTimeout(() => {
        closeModal();
      }, 900);
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Network error while testing connection.",
      });
      setSubmitting(null);
    }
  }

  async function disconnectPlatform() {
    if (!modalPlatform) return;
    setSubmitting("disconnect");
    setFeedback(null);
    await fetch("/api/marketing/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: modalPlatform.platform,
        category: modalPlatform.category,
        account_label: accountLabel.trim() || modalPlatform.name,
        status: "disconnected",
      }),
    });
    setSubmitting(null);
    router.refresh();
    closeModal();
  }

  const activeSchema = modalPlatform ? CONNECTOR_SCHEMAS[modalPlatform.platform] : null;
  const activeExisting = modalPlatform ? byPlatform.get(modalPlatform.platform) : null;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4 text-primary" />
              Multi-Platform Marketing Connectors
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Connect Facebook, Instagram, Threads, YouTube, LinkedIn, X, WordPress, Blogspot, Custom Websites, Meta Ads, and GA4 directly without paid middlemen.
            </p>
          </div>
          <Link href="/connections" className="text-xs font-medium text-primary hover:underline">
            Global MCP &amp; OAuth Servers →
          </Link>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PLATFORM_CATALOG.map((p) => {
            const existing = byPlatform.get(p.platform);
            const curStatus = existing?.status ?? "disconnected";

            return (
              <div key={p.platform} className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background/70 p-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {p.category === "paid_ads" ? (
                        <Megaphone className="size-3.5 text-primary" />
                      ) : p.category === "cms" ? (
                        <Globe className="size-3.5 text-primary" />
                      ) : (
                        <Plug className="size-3.5 text-primary" />
                      )}
                      {p.name}
                    </span>
                    <Badge
                      variant={curStatus === "connected" ? "default" : curStatus === "dry_run" ? "secondary" : "outline"}
                      className="text-[10px]"
                    >
                      {curStatus === "connected" && <CheckCircle2 className="mr-1 size-3" />}
                      {curStatus}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{p.hint}</p>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">Adapter: {p.source}</p>
                  {existing?.account_label && (
                    <p className="mt-1 text-xs text-foreground">Account: {existing.account_label}</p>
                  )}
                </div>

                {p.platform === "tiktok_bluesky_mcp" ? (
                  <Link
                    href="/connections"
                    className="inline-flex h-7 w-full items-center justify-center rounded-md border border-border bg-background px-2.5 text-xs font-medium hover:bg-accent"
                  >
                    Configure MCP Sidecar →
                  </Link>
                ) : (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => openModal(p)}
                    className="w-full gap-1.5"
                  >
                    <KeyRound className="size-3" />
                    {curStatus === "disconnected" ? "Connect / Configure" : "Configure"}
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {modalPlatform && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="connector-dialog-title"
            tabIndex={-1}
            className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-2xl outline-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 id="connector-dialog-title" className="flex items-center gap-2 text-base font-semibold">
                  <KeyRound className="size-4 text-primary" />
                  {modalPlatform.name}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {activeSchema?.testDescription ?? modalPlatform.hint}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Close modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Account / Page Label
                </label>
                <input
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder={modalPlatform.name}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
                />
              </div>

              {activeSchema?.fields.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>
                      {field.label}
                      {field.required && <span className="ml-0.5 text-primary">*</span>}
                    </span>
                    {field.secret && (
                      <span className="font-mono text-[10px] text-muted-foreground/80">server-only</span>
                    )}
                  </label>
                  {field.type === "textarea" ? (
                    <textarea
                      rows={3}
                      value={fieldValues[field.key] ?? ""}
                      onChange={(e) =>
                        setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary"
                    />
                  ) : (
                    <input
                      type={field.type === "password" ? "password" : "text"}
                      value={fieldValues[field.key] ?? ""}
                      onChange={(e) =>
                        setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
                    />
                  )}
                </div>
              ))}

              {(modalPlatform.platform === "youtube" ||
                modalPlatform.platform === "facebook" ||
                modalPlatform.platform === "instagram") && (
                <div className="rounded-lg border border-border bg-background/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Connected Channels ({discoveredChannels.length})
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={fetchingChannels}
                      onClick={() => void fetchPlatformChannels()}
                      className="h-7 text-xs"
                    >
                      {fetchingChannels ? "Fetching..." : "Fetch Connected Channels"}
                    </Button>
                  </div>

                  {discoveredChannels.length > 0 && (
                    <div className="mt-2 flex max-h-36 flex-col gap-1.5 overflow-y-auto">
                      {discoveredChannels.map((ch) => {
                        const checked = selectedChannelIds.includes(ch.id);
                        const idKey =
                          modalPlatform.platform === "youtube"
                            ? "channel_id"
                            : modalPlatform.platform === "facebook"
                              ? "page_id"
                              : "ig_user_id";
                        const isPrimary = fieldValues[idKey] === ch.id;
                        return (
                          <div
                            key={ch.id}
                            className="flex items-center justify-between gap-2 rounded border border-border/70 bg-card px-2.5 py-1.5 text-xs"
                          >
                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedChannelIds((prev) =>
                                    prev.includes(ch.id)
                                      ? prev.filter((id) => id !== ch.id)
                                      : [...prev, ch.id],
                                  )
                                }
                                className="size-3.5 accent-primary"
                              />
                              <span className="truncate font-medium">{ch.title}</span>
                              {ch.handle && (
                                <span className="text-[10px] text-muted-foreground">{ch.handle}</span>
                              )}
                            </label>
                            <button
                              type="button"
                              onClick={() => setFieldValues((prev) => ({ ...prev, [idKey]: ch.id }))}
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${
                                isPrimary
                                  ? "bg-primary/20 font-semibold text-primary"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {isPrimary ? "Default" : "Set Default"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={allowAgentChannelPick}
                      onChange={(e) => setAllowAgentChannelPick(e.target.checked)}
                      className="size-3.5 accent-primary"
                    />
                    <span>Allow AI Agents to choose which connected channel to publish to</span>
                  </label>
                </div>
              )}

              {modalPlatform.platform === "custom_llm_endpoint" && (
                <div className="rounded-lg border border-border bg-background/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Available Models from Endpoint
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={fetchingModels || !(fieldValues.endpoint_url ?? "").trim()}
                      onClick={() => void fetchCustomEndpointModels()}
                      className="h-7 text-xs"
                    >
                      {fetchingModels ? "Fetching..." : "Fetch Models"}
                    </Button>
                  </div>
                  {endpointModels.length > 0 && (
                    <select
                      value={fieldValues.default_model ?? ""}
                      onChange={(e) =>
                        setFieldValues((prev) => ({ ...prev, default_model: e.target.value }))
                      }
                      className="mt-2 w-full rounded-lg border border-border bg-card px-3 py-1.5 font-mono text-xs outline-none focus:border-primary"
                    >
                      {endpointModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {feedback && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    feedback.kind === "ok"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-destructive/50 bg-destructive/10 text-destructive"
                  }`}
                >
                  {feedback.kind === "ok" ? (
                    <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div>
                {activeExisting && activeExisting.status !== "disconnected" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={submitting !== null}
                    onClick={disconnectPlatform}
                    className="text-xs text-destructive hover:text-destructive"
                  >
                    {submitting === "disconnect" ? "Disconnecting..." : "Disconnect"}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submitting !== null}
                  onClick={() => testAndConnect("dry_run")}
                >
                  {submitting === "dry_run" ? "Saving..." : "Save as Dry-Run"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={submitting !== null}
                  onClick={() => testAndConnect("live")}
                >
                  {submitting === "live" ? "Testing Live..." : "Test & Connect Live"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

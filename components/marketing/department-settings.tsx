"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe, Plus, Settings2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DepartmentSettingsState } from "@/lib/marketing/workspace";

type ClaimRow = {
  id: string;
  claim_text: string;
  metric_value: string | null;
  source_ref: string;
  status: string;
};

export function DepartmentSettings({
  settings,
  claims,
  messagingDrafts = [],
  mcpNames,
}: {
  settings: DepartmentSettingsState;
  claims: ClaimRow[];
  messagingDrafts?: Array<{ id: string; title: string; version: number | null; created_at: string }>;
  mcpNames: string[];
}) {
  const router = useRouter();
  const [timezone, setTimezone] = useState(settings.timezone);
  const [dailyCap, setDailyCap] = useState(String(settings.daily_spend_cap_usd));
  const [adCap, setAdCap] = useState(String(settings.ad_daily_cap_usd));
  const [autoRoute, setAutoRoute] = useState(settings.auto_route);
  const [autoHandoff, setAutoHandoff] = useState(settings.auto_handoff);
  const [feedbackLoop, setFeedbackLoop] = useState(settings.feedback_loop_enabled);
  const [saving, setSaving] = useState(false);

  const [claimText, setClaimText] = useState("");
  const [metricVal, setMetricVal] = useState("");
  const [sourceRef, setSourceRef] = useState("");
  const [addingClaim, setAddingClaim] = useState(false);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await fetch("/api/marketing/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timezone,
        daily_spend_cap_usd: Number(dailyCap) || 0,
        ad_daily_cap_usd: Number(adCap) || 0,
        auto_route: autoRoute,
        auto_handoff: autoHandoff,
        feedback_loop_enabled: feedbackLoop,
      }),
    });
    setSaving(false);
    router.refresh();
  }

  async function addClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!claimText.trim() || !sourceRef.trim()) return;
    setAddingClaim(true);
    await fetch("/api/marketing/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claim_text: claimText.trim(),
        metric_value: metricVal.trim() || undefined,
        source_ref: sourceRef.trim(),
      }),
    });
    setAddingClaim(false);
    setClaimText("");
    setMetricVal("");
    setSourceRef("");
    router.refresh();
  }

  const [approving, setApproving] = useState<string | null>(null);
  const [approveError, setApproveError] = useState<string | null>(null);
  async function approveMessaging(documentId: string) {
    setApproving(documentId);
    setApproveError(null);
    const res = await fetch("/api/marketing/messaging/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document_id: documentId }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; warning?: string };
    setApproving(null);
    if (!res.ok || body.warning) setApproveError(body.error ?? body.warning ?? "approval failed");
    router.refresh();
  }

  async function toggleClaim(c: ClaimRow) {
    await fetch("/api/marketing/claims", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, status: c.status === "active" ? "retired" : "active" }),
    });
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings2 className="size-4 text-primary" />
            Marketing Department Settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveSettings} className="flex flex-col gap-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Timezone (IANA)</span>
                <input
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Daily LLM Cap ($)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={dailyCap}
                  onChange={(e) => setDailyCap(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Daily Ad Cap ($)</span>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={adCap}
                  onChange={(e) => setAdCap(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 tabular-nums outline-none focus:border-primary"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-border bg-background/60 p-3">
              <label className="flex items-center justify-between">
                <span>Auto-route incoming CEO &amp; direct tasks to bots</span>
                <input type="checkbox" checked={autoRoute} onChange={(e) => setAutoRoute(e.target.checked)} className="size-4 accent-primary" />
              </label>
              <label className="flex items-center justify-between">
                <span>Enable automatic inter-bot handoffs</span>
                <input type="checkbox" checked={autoHandoff} onChange={(e) => setAutoHandoff(e.target.checked)} className="size-4 accent-primary" />
              </label>
              <label className="flex items-center justify-between">
                <span>Enable analytics → intelligence feedback loop</span>
                <input type="checkbox" checked={feedbackLoop} onChange={(e) => setFeedbackLoop(e.target.checked)} className="size-4 accent-primary" />
              </label>
            </div>

            <Button type="submit" disabled={saving} className="w-fit">
              {saving ? "Saving..." : "Save Department Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe className="size-4 text-primary" />
            Channels, CMS &amp; Global Governance
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span>Blog / CMS (WordPress, Blogspot, Webhook)</span>
            <Badge variant="outline">Ready (Phase 2)</Badge>
          </div>
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span>Meta Business (Ads, CAPI, Pages, IG, Threads)</span>
            <Badge variant="outline">Free Direct API (Phase 5)</Badge>
          </div>
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <span>Connected MCP Servers</span>
            <span className="text-muted-foreground">{mcpNames.length ? mcpNames.join(", ") : "None yet"}</span>
          </div>
          <div className="flex flex-wrap gap-4 pt-2 text-xs">
            <Link href="/connections" className="text-primary hover:underline">Manage Connections →</Link>
            <Link href="/rules" className="text-primary hover:underline">Global &amp; ACEO Credit Caps →</Link>
            <Link href="/knowledge" className="text-primary hover:underline">Messaging House →</Link>
          </div>
        </CardContent>
      </Card>

      {/* Claims Library */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-success" />
            Verified Claims Library ({claims.length})
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Publish Gate blocks any quantitative claim in customer-facing drafts not registered here.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {messagingDrafts.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3">
              <p className="text-xs text-muted-foreground">
                Messaging Houses waiting for your approval. Agents don&apos;t use them, and their claims don&apos;t count at the
                Publish Gate, until you approve.
              </p>
              {messagingDrafts.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">
                    {d.title}
                    {d.version ? <span className="ml-1 text-xs text-muted-foreground">v{d.version}</span> : null}
                  </span>
                  <Button size="xs" disabled={approving === d.id} onClick={() => approveMessaging(d.id)}>
                    {approving === d.id ? "Approving…" : "Approve"}
                  </Button>
                </div>
              ))}
              {approveError && <p className="text-xs text-destructive">{approveError}</p>}
            </div>
          )}
          <form onSubmit={addClaim} className="grid gap-2 sm:grid-cols-4">
            <input
              value={claimText}
              onChange={(e) => setClaimText(e.target.value)}
              placeholder="Claim text (e.g. Launch in 60 days)"
              className="sm:col-span-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
            />
            <input
              value={metricVal}
              onChange={(e) => setMetricVal(e.target.value)}
              placeholder="Metric (e.g. 60 days, $950)"
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
            />
            <div className="flex gap-2">
              <input
                value={sourceRef}
                onChange={(e) => setSourceRef(e.target.value)}
                placeholder="Source URL / Doc"
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
              />
              <Button type="submit" size="sm" disabled={addingClaim} className="gap-1">
                <Plus className="size-3.5" /> Add
              </Button>
            </div>
          </form>

          <div className="flex flex-col gap-2">
            {claims.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{c.claim_text}</span>
                  <span className="ml-2 text-xs text-muted-foreground">({c.source_ref})</span>
                </div>
                <div className="flex items-center gap-2">
                  {c.metric_value && <Badge variant="secondary">{c.metric_value}</Badge>}
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => toggleClaim(c)}
                    title={c.status === "proposed" ? "Drafted by the Intelligence Bot: activate it once you've checked the source" : undefined}
                  >
                    {c.status === "active" ? "Active" : c.status === "proposed" ? "Proposed · activate" : "Retired"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

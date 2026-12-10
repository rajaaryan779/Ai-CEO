"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Globe, Megaphone, Plug, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type DeptConn = {
  id: string;
  platform: string;
  category: string;
  account_label: string | null;
  status: string;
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
  const [editing, setEditing] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState<"connected" | "dry_run" | "disconnected">("dry_run");
  const [saving, setSaving] = useState(false);

  const byPlatform = new Map(connections.map((c) => [c.platform, c]));

  async function savePlatform(p: (typeof PLATFORM_CATALOG)[number]) {
    setSaving(true);
    await fetch("/api/marketing/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: p.platform,
        category: p.category,
        account_label: label.trim() || p.name,
        status,
      }),
    });
    setSaving(false);
    setEditing(null);
    router.refresh();
  }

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
            const isEdit = editing === p.platform;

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

                {isEdit ? (
                  <div className="flex flex-col gap-2 border-t border-border pt-2">
                    <input
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Handle / Page / Site URL"
                      className="rounded border border-border bg-card px-2.5 py-1 text-xs outline-none focus:border-primary"
                    />
                    <div className="flex items-center gap-1.5">
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as "connected" | "dry_run" | "disconnected")}
                        className="flex-1 rounded border border-border bg-card px-2 py-1 text-xs"
                      >
                        <option value="connected">Connected (Live)</option>
                        <option value="dry_run">Dry Run (Safe Test)</option>
                        <option value="disconnected">Disconnected</option>
                      </select>
                      <Button size="xs" disabled={saving} onClick={() => savePlatform(p)}>
                        Save
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setEditing(p.platform);
                      setLabel(existing?.account_label ?? "");
                      setStatus((existing?.status as "connected" | "dry_run" | "disconnected") ?? "dry_run");
                    }}
                    className="w-full"
                  >
                    {curStatus === "disconnected" ? "Connect Platform" : "Configure"}
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

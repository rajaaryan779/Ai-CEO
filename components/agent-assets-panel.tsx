"use client";

import { useEffect, useState } from "react";
import { Bell, Download, FileText, Film, Filter, Image as ImageIcon, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AgentChatWorkspace } from "@/components/agent-chat-workspace";
import { ATTACH_CONTEXT_EVENT, attachAssetToAgentChat } from "@/components/chat-attach";

type AssetDocument = {
  id: string;
  title: string;
  kind: string;
  department: string;
  agent_key: string;
  excerpt: string;
  download_url?: string;
  format?: string;
  size_bytes?: number;
  created_at: string;
};

type AssetMedia = {
  id: string;
  title: string;
  kind: string;
  channel: string;
  status: string;
  department: string;
  agent_key: string;
  post_format: string;
  media_urls: string[];
  video_url: string | null;
  created_at: string;
};

type AgentNotification = {
  id: string;
  agent_key: string;
  department: string;
  title: string;
  status: string;
  created_at: string;
};

const DEPARTMENT_OPTIONS = [
  { value: "all", label: "All Departments" },
  { value: "marketing", label: "Marketing" },
  { value: "sales", label: "Sales" },
  { value: "global", label: "Global / Company" },
];

const AGENT_OPTIONS = [
  { value: "all", label: "All Agents" },
  { value: "ceo", label: "AI CEO" },
  { value: "marketing", label: "Marketing Head" },
  { value: "marketing:intel", label: "Intelligence Bot" },
  { value: "marketing:seo", label: "SEO / GEO / AEO Bot" },
  { value: "marketing:creative", label: "Content & Creative Bot" },
  { value: "marketing:scheduler", label: "Planner & Scheduler Bot" },
  { value: "marketing:publisher", label: "Social & CMS Publisher" },
  { value: "marketing:analytics", label: "Meta Ads & Analytics Bot" },
  { value: "sales", label: "Sales Agent" },
];

// More than this buries the rest of the page.
const DOCS_SHOWN = 6;

export { attachAssetToAgentChat };

export function AgentAssetsPanel({
  mode,
  fixedDepartment,
  fixedAgentKey,
  showFilters = false,
  allowAskAgent = false,
  chat,
}: {
  mode: "documents" | "media" | "both";
  fixedDepartment?: string;
  fixedAgentKey?: string;
  showFilters?: boolean;
  allowAskAgent?: boolean;
  /** With mode "both": adds a Chat tab with the agent's full chat and history. */
  chat?: {
    agentKey: string;
    agentName: string;
    canDelegateToBots?: boolean;
    botOptions?: Array<{ id: string; name: string }>;
  };
}) {
  const [department, setDepartment] = useState(fixedDepartment ?? "all");
  const [agentKey, setAgentKey] = useState(fixedAgentKey ?? "all");
  const [documents, setDocuments] = useState<AssetDocument[]>([]);
  const [media, setMedia] = useState<AssetMedia[]>([]);
  const [notifications, setNotifications] = useState<AgentNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllDocs, setShowAllDocs] = useState(false);
  const [activeTab, setActiveTab] = useState<"documents" | "media" | "chat">(mode === "media" ? "media" : "documents");

  // "Ask agent" on a document or media item opens the Chat tab, which picks the item up.
  useEffect(() => {
    if (!chat || mode !== "both") return;
    const open = () => setActiveTab("chat");
    window.addEventListener(ATTACH_CONTEXT_EVENT, open);
    return () => window.removeEventListener(ATTACH_CONTEXT_EVENT, open);
  }, [chat, mode]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      department: fixedDepartment ?? department,
      agent_key: fixedAgentKey ?? agentKey,
    });
    fetch(`/api/assets?${params.toString()}`)
      .then((r) => r.json())
      .then((json: { documents?: AssetDocument[]; media?: AssetMedia[]; notifications?: AgentNotification[] }) => {
        if (!active) return;
        setDocuments(json.documents ?? []);
        setMedia(json.media ?? []);
        setNotifications(json.notifications ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [department, agentKey, fixedDepartment, fixedAgentKey]);

  const showChat = Boolean(chat) && mode === "both" && activeTab === "chat";
  const showDocs = mode === "documents" || (mode === "both" && activeTab === "documents");
  const showMedia = mode === "media" || (mode === "both" && activeTab === "media");

  return (
    <div className="flex flex-col gap-3">
      {notifications.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-300">
            <Bell className="size-3.5 shrink-0" />
            <span>
              <strong>{notifications.length} completed / ready item(s)</strong> — latest: &ldquo;
              {notifications[0].title.slice(0, 72)}&rdquo;
            </span>
          </div>
          <Badge variant="outline" className="border-emerald-500/50 text-[10px] text-emerald-300">
            {documents.length} docs · {media.length} media
          </Badge>
        </div>
      )}

      {(showFilters || mode === "both") && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {mode === "both" ? (
            <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5 text-xs">
              {chat && (
                <button
                  type="button"
                  onClick={() => setActiveTab("chat")}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 ${
                    activeTab === "chat"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <MessageSquare className="size-3.5" />
                  Chat
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("documents")}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 ${
                  activeTab === "documents"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="size-3.5" />
                Documents ({documents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("media")}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 ${
                  activeTab === "media"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <ImageIcon className="size-3.5" />
                Media ({media.length})
              </button>
            </div>
          ) : (
            <div />
          )}

          {showFilters && !showChat && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="flex items-center gap-1 text-muted-foreground">
                <Filter className="size-3.5" />
                Filter:
              </span>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs outline-none focus:border-primary"
              >
                {DEPARTMENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select
                value={agentKey}
                onChange={(e) => setAgentKey(e.target.value)}
                className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs outline-none focus:border-primary"
              >
                {AGENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {showChat && chat ? (
        <AgentChatWorkspace
          agentKey={chat.agentKey}
          agentName={chat.agentName}
          canDelegateToBots={chat.canDelegateToBots}
          botOptions={chat.botOptions}
        />
      ) : loading ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Loading documents and media...</p>
      ) : (
        <>
          {showDocs && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {documents.length === 0 ? (
                <p className="col-span-full rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No documents or deliverable files for this filter yet.
                </p>
              ) : (
                (showAllDocs ? documents : documents.slice(0, DOCS_SHOWN)).map((doc) => (
                  <Card key={doc.id} className="border-border/80 bg-card/70">
                    <CardContent className="flex flex-col justify-between gap-3 p-4 text-xs">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground" title={doc.title}>
                          {doc.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px]">
                            {doc.kind}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {doc.department}
                          </Badge>
                          <span className="font-mono text-[10px] text-muted-foreground">{doc.agent_key}</span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-[11px] text-muted-foreground">{doc.excerpt}</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/50 pt-2.5">
                        {doc.download_url && (
                          <a
                            href={doc.download_url}
                            download
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary"
                          >
                            <Download className="size-3" />
                            {doc.format?.toUpperCase() ?? "Download"}
                          </a>
                        )}
                        {doc.download_url && doc.format === "md" && (["word", "html"] as const).map((as) => (
                          <a key={as} href={`${doc.download_url}&as=${as}`} download className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                            {as === "word" ? "Word" : "HTML"}
                          </a>
                        ))}
                        {allowAskAgent && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              attachAssetToAgentChat(
                                doc.title,
                                `[Document: ${doc.title} (${doc.kind})]\n${doc.excerpt}${doc.download_url ? `\nDownload URL: ${doc.download_url}` : ""}`,
                              )
                            }
                            className="h-7 gap-1 px-2.5 text-[11px]"
                          >
                            <MessageSquare className="size-3" />
                            Ask Agent
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
              {documents.length > DOCS_SHOWN && (
                <Button type="button" size="sm" variant="outline" className="col-span-full" onClick={() => setShowAllDocs(!showAllDocs)}>
                  {showAllDocs ? "Show fewer" : `Show all ${documents.length} documents`}
                </Button>
              )}
            </div>
          )}

          {showMedia && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {media.length === 0 ? (
                <p className="col-span-full rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No media or content assets for this filter yet.
                </p>
              ) : (
                media.map((item) => (
                  <Card key={item.id} className="border-border/80 bg-card/70">
                    <CardContent className="flex flex-col gap-2 p-3.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{item.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px]">
                              {item.channel} · {item.post_format}
                            </Badge>
                            <Badge variant="secondary" className="text-[10px]">
                              {item.status}
                            </Badge>
                            <span className="font-mono text-[10px] text-muted-foreground">{item.agent_key}</span>
                          </div>
                        </div>
                        {allowAskAgent && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              attachAssetToAgentChat(
                                item.title,
                                `[Media Asset: ${item.title} | channel=${item.channel} | format=${item.post_format} | status=${item.status}]\nMedia URLs: ${item.media_urls.join(", ") || "none"}${item.video_url ? `\nVideo: ${item.video_url}` : ""}`,
                              )
                            }
                            className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                          >
                            <MessageSquare className="size-3" />
                            Use in Chat
                          </Button>
                        )}
                      </div>
                      {item.media_urls[0] && (
                        <img
                          src={item.media_urls[0]}
                          alt={item.title}
                          className="h-28 w-full rounded-lg border border-border object-cover"
                        />
                      )}
                      {item.video_url && (
                        <div className="flex items-center gap-1.5 text-[11px] text-sky-400">
                          <Film className="size-3.5" />
                          <span className="truncate">{item.video_url}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

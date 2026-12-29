import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { listDeliverables } from "@/lib/intelligence/deliverables";
import { guarded } from "@/lib/auth/guard";

export type AssetDocument = {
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

export type AssetMedia = {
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

export type AgentNotification = {
  id: string;
  agent_key: string;
  department: string;
  title: string;
  status: string;
  created_at: string;
};

function inferBotKeyFromText(text: string): string {
  const t = text.toLowerCase();
  if (t.includes("competitor") || t.includes("deep research") || t.includes("crawl:") || t.includes("[bot:intel]")) {
    return "marketing:intel";
  }
  if (t.includes("seo") || t.includes("geo") || t.includes("aeo") || t.includes("[bot:seo]")) {
    return "marketing:seo";
  }
  if (t.includes("creative") || t.includes("carousel") || t.includes("newsletter") || t.includes("[bot:creative]")) {
    return "marketing:creative";
  }
  if (t.includes("schedule") || t.includes("[bot:scheduler]")) {
    return "marketing:scheduler";
  }
  if (t.includes("publish") || t.includes("[bot:publisher]")) {
    return "marketing:publisher";
  }
  if (t.includes("ads") || t.includes("ga4") || t.includes("[bot:analytics]")) {
    return "marketing:analytics";
  }
  return "marketing";
}

async function handleGet(request: Request) {
  const { searchParams } = new URL(request.url);
  const deptFilter = (searchParams.get("department") ?? "all").toLowerCase();
  const agentFilter = (searchParams.get("agent_key") ?? "all").toLowerCase();

  const business = await getPrimaryBusiness();
  if (!business) {
    return NextResponse.json({ documents: [], media: [], notifications: [] });
  }

  const supabase = getSupabase();
  const [docsRes, contentRes, tasksRes] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, kind, department, body, created_at, updated_at")
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("content_items")
      .select("id, title, kind, channel, status, department, post_format, media_urls, video_url, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("tasks")
      .select("id, agent, description, status, created_at, objectives!inner(business_id)")
      .eq("objectives.business_id", business.id)
      .in("status", ["done", "needs_approval"])
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const docs: AssetDocument[] = (docsRes.data ?? []).map((d) => ({
    id: d.id as string,
    title: d.title as string,
    kind: (d.kind as string) ?? "playbook",
    department: (d.department as string) ?? "global",
    agent_key: inferBotKeyFromText(`${d.title ?? ""} ${(d.body as string)?.slice(0, 200) ?? ""}`),
    excerpt: String(d.body ?? "").slice(0, 360),
    download_url: `/api/marketing/deliverables?document=${d.id}`,
    format: "md",
    created_at: (d.updated_at as string) || (d.created_at as string),
  }));

  // Newest file first, ahead of database documents.
  docs.unshift(
    ...listDeliverables().map((file) => ({
      id: `file:${file.filename}`,
      title: file.filename,
      kind: `file:${file.format}`,
      department: "marketing",
      agent_key: file.filename.includes("meta-ads-report") ? "marketing:analytics" : "marketing:intel",
      excerpt: `Stored ${file.format.toUpperCase()} deliverable (${(file.size_bytes / 1024).toFixed(1)} KB)`,
      download_url: file.download_url,
      format: file.format,
      size_bytes: file.size_bytes,
      created_at: file.modified_at ?? new Date().toISOString(),
    })),
  );

  const media: AssetMedia[] = (contentRes.data ?? []).map((c) => {
    const urls = Array.isArray(c.media_urls) ? (c.media_urls as string[]) : [];
    const videoUrl = (c.video_url as string | null) ?? null;
    const dept = (c.department as string) ?? "marketing";
    return {
      id: c.id as string,
      title: c.title as string,
      kind: (c.kind as string) ?? "social",
      channel: (c.channel as string) ?? "linkedin",
      status: (c.status as string) ?? "draft",
      department: dept,
      agent_key: dept === "marketing" ? inferBotKeyFromText(`${c.title ?? ""} ${c.kind ?? ""}`) : dept,
      post_format: (c.post_format as string) ?? "text",
      media_urls: urls,
      video_url: videoUrl,
      created_at: c.created_at as string,
    };
  });

  const notifications: AgentNotification[] = (tasksRes.data ?? []).map((t) => {
    const dept = (t.agent as string) ?? "marketing";
    const desc = String(t.description ?? "");
    return {
      id: t.id as string,
      agent_key: dept === "marketing" ? inferBotKeyFromText(desc) : dept,
      department: dept,
      title: desc.replace(/^\[priority:[^\]]+\]\s*/i, "").replace(/^\[bot:[^\]]+\]\s*/i, ""),
      status: t.status as string,
      created_at: t.created_at as string,
    };
  });

  const matchFilters = (item: { department: string; agent_key: string }) => {
    if (deptFilter !== "all" && item.department.toLowerCase() !== deptFilter) return false;
    if (agentFilter !== "all" && item.agent_key.toLowerCase() !== agentFilter) return false;
    return true;
  };

  return NextResponse.json({
    documents: docs.filter(matchFilters),
    media: media.filter(matchFilters),
    notifications: notifications.filter(matchFilters),
  });
}

export const GET = guarded(handleGet);

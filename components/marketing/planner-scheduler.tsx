"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Clock, Film, Image as ImageIcon, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DepartmentSettingsState } from "@/lib/marketing/workspace";
import { localDay, toLocalInput } from "@/lib/marketing/calendar";

type PostFormat = "text" | "image" | "video" | "reel" | "carousel" | "pdf_carousel" | "article" | "short";

type ContentRow = {
  id: string;
  title: string;
  kind: string;
  channel: string;
  status: string;
  scheduled_for: string | null;
  post_format?: string | null;
  media_urls?: string[] | null;
  video_url?: string | null;
  gate?: { passed?: boolean; reasons?: string[] } | null;
  created_at: string;
};

const CHANNEL_FORMAT_OPTIONS: Record<string, Array<{ value: PostFormat; label: string }>> = {
  linkedin: [
    { value: "text", label: "Text Post" },
    { value: "image", label: "Image Post" },
    { value: "pdf_carousel", label: "PDF Carousel (Document)" },
  ],
  instagram: [
    { value: "image", label: "Image Post" },
    { value: "reel", label: "Video / Reel" },
    { value: "carousel", label: "Multi-Image Carousel" },
  ],
  facebook: [
    { value: "text", label: "Text Post" },
    { value: "image", label: "Image Post" },
    { value: "video", label: "Video Post" },
  ],
  youtube: [
    { value: "video", label: "Standard Video" },
    { value: "short", label: "YouTube Short" },
  ],
  x: [
    { value: "text", label: "Text / Thread" },
    { value: "image", label: "Image Post" },
    { value: "video", label: "Video Post" },
  ],
  wordpress: [
    { value: "article", label: "Blog Article + Featured Image" },
    { value: "video", label: "Article + Video Embed" },
  ],
  blogspot: [
    { value: "article", label: "Blog Post + Featured Image" },
    { value: "video", label: "Blog Post + Video Embed" },
  ],
  newsletter: [
    { value: "text", label: "Email Broadcast" },
    { value: "image", label: "Email + Header Image" },
  ],
};

function defaultFormatForChannel(ch: string): PostFormat {
  return CHANNEL_FORMAT_OPTIONS[ch]?.[0]?.value ?? "text";
}

function defaultKindForChannel(ch: string): "social" | "article" | "newsletter" {
  if (ch === "wordpress" || ch === "blogspot") return "article";
  if (ch === "newsletter") return "newsletter";
  return "social";
}

// Overdue first, then day by day in the business's time zone, then drafts with no slot.
function groupByDay(items: ContentRow[], timeZone: string, now: number) {
  const groups = new Map<string, { label: string; items: ContentRow[] }>();
  const add = (key: string, label: string, item: ContentRow) => {
    if (!groups.has(key)) groups.set(key, { label, items: [] });
    groups.get(key)!.items.push(item);
  };
  for (const i of items) {
    if (i.status === "published") add("3", "Published", i);
    else if (i.status === "rejected") add("4", "Rejected", i);
    else if (!i.scheduled_for) add("2", "No slot yet", i);
    else if (Date.parse(i.scheduled_for) <= now) add("0", "Due", i);
    else {
      const at = new Date(i.scheduled_for);
      add(`1${localDay(at, timeZone)}`, at.toLocaleDateString("en-GB", { timeZone, weekday: "long", day: "numeric", month: "long" }), i);
    }
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, g]) => ({ key, label: g.label, items: g.items.sort((a, b) => (a.scheduled_for ?? "").localeCompare(b.scheduled_for ?? "")) }));
}

export function PlannerScheduler({
  contentItems,
  settings,
}: {
  contentItems: ContentRow[];
  settings: DepartmentSettingsState;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState("");
  const [saving, setSaving] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [mTitle, setMTitle] = useState("");
  const [mChannel, setMChannel] = useState("linkedin");
  const [mKind, setMKind] = useState<"social" | "article" | "newsletter">("social");
  const [mFormat, setMFormat] = useState<PostFormat>("text");
  const [mMediaInput, setMMediaInput] = useState("");
  const [mVideoUrl, setMVideoUrl] = useState("");
  const [mBody, setMBody] = useState("");
  const [mDate, setMDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"auto" | "due" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  async function runCalendar(action: "auto" | "due") {
    setBusy(action);
    setNotice(null);
    const res = await fetch(`/api/marketing/schedule/${action}`, { method: "POST" });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string; scheduled?: { title: string; local: string }[]; waiting?: { title: string }[]; skipped?: { title: string; reason: string }[];
    };
    setBusy(null);
    if (!res.ok) return setNotice(json.error ?? "That did not work. Try again.");
    const done =
      action === "auto"
        ? json.scheduled?.length ? `Scheduled ${json.scheduled.map((s) => `"${s.title}" for ${s.local}`).join(", ")}.` : "No draft needed a slot."
        : json.waiting?.length ? `Waiting for your approval on the Overview page: ${json.waiting.map((w) => `"${w.title}"`).join(", ")}.` : "Nothing was sent for approval.";
    setNotice([done, ...(json.skipped ?? []).map((s) => `"${s.title}": ${s.reason}.`)].join(" "));
    router.refresh();
  }

  const formatOptions = CHANNEL_FORMAT_OPTIONS[mChannel] ?? [{ value: "text" as PostFormat, label: "Text Post" }];
  const needsImageUrls = mFormat === "image" || mFormat === "carousel" || mFormat === "pdf_carousel" || mFormat === "article";
  const needsVideoUrl = mFormat === "video" || mFormat === "reel" || mFormat === "short";

  function handleChannelChange(nextChannel: string) {
    setMChannel(nextChannel);
    setMKind(defaultKindForChannel(nextChannel));
    setMFormat(defaultFormatForChannel(nextChannel));
    setFormError(null);
  }

  async function createManualPost(e: React.FormEvent) {
    e.preventDefault();
    if (!mTitle.trim() || !mBody.trim() || !mDate) {
      setFormError("Title, copy, and scheduled time are required.");
      return;
    }
    const mediaUrls = needsImageUrls
      ? mMediaInput
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const videoUrl = needsVideoUrl ? mVideoUrl.trim() || null : null;

    setCreating(true);
    setFormError(null);
    const res = await fetch("/api/marketing/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: mTitle.trim(),
        channel: mChannel,
        kind: mKind,
        post_format: mFormat,
        media_urls: mediaUrls,
        video_url: videoUrl,
        body: mBody.trim(),
        scheduled_for: mDate,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setCreating(false);
    if (!res.ok) {
      setFormError(json.error ?? "Failed to schedule post.");
      return;
    }
    setMTitle("");
    setMBody("");
    setMDate("");
    setMMediaInput("");
    setMVideoUrl("");
    setManualOpen(false);
    router.refresh();
  }

  async function saveSchedule(id: string) {
    if (!dateInput) return;
    setSaving(true);
    const res = await fetch("/api/marketing/schedule", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, scheduled_for: dateInput }),
    });
    setSaving(false);
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return setNotice(json.error ?? "Could not reschedule.");
    }
    setNotice(null);
    setEditingId(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4 text-primary" />
              Channel Cadence &amp; Frequency Caps
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              All times are {settings.timezone}. Scheduling never publishes: a due post waits for your approval. On the hosted app, due posts are sent for approval automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runCalendar("auto")}>
              {busy === "auto" ? "Scheduling..." : "Give drafts a slot"}
            </Button>
            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => runCalendar("due")}>
              {busy === "due" ? "Sending..." : "Send due posts for approval"}
            </Button>
            <Button size="sm" onClick={() => setManualOpen((v) => !v)} className="gap-1.5">
              <Plus className="size-3.5" />
              Schedule Manual Post
            </Button>
            <Link href="/campaigns" className="text-xs font-medium text-primary hover:underline">
              Campaigns →
            </Link>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {notice && <p role="status" className="rounded-lg border border-border bg-background/70 p-3 text-sm">{notice}</p>}
          {manualOpen && (
            <form onSubmit={createManualPost} className="grid gap-3 rounded-xl border border-primary/40 bg-background/80 p-4 text-sm sm:grid-cols-4">
              <input
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="Post title / hook"
                className="sm:col-span-2 rounded-lg border border-border bg-card px-3 py-1.5 outline-none focus:border-primary"
              />
              <select
                value={mChannel}
                onChange={(e) => handleChannelChange(e.target.value)}
                className="rounded-lg border border-border bg-card px-3 py-1.5 outline-none focus:border-primary"
              >
                <option value="linkedin">LinkedIn</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="youtube">YouTube</option>
                <option value="x">X (Twitter)</option>
                <option value="wordpress">WordPress Blog</option>
                <option value="blogspot">Blogspot</option>
                <option value="newsletter">Newsletter</option>
              </select>
              <select
                value={mFormat}
                onChange={(e) => setMFormat(e.target.value as PostFormat)}
                className="rounded-lg border border-border bg-card px-3 py-1.5 outline-none focus:border-primary"
              >
                {formatOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {needsImageUrls && (
                <div className="sm:col-span-4">
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ImageIcon className="size-3.5 text-primary" />
                    {mFormat === "pdf_carousel"
                      ? "PDF Document / Slide Image URLs (comma or newline separated)"
                      : mFormat === "carousel"
                        ? "Carousel Image URLs (comma or newline separated)"
                        : "Image URL (https://...)"}
                  </label>
                  <input
                    value={mMediaInput}
                    onChange={(e) => setMMediaInput(e.target.value)}
                    placeholder={
                      mFormat === "pdf_carousel"
                        ? "https://cdn.example.com/deck.pdf"
                        : "https://cdn.example.com/post-image.png"
                    }
                    className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs outline-none focus:border-primary"
                  />
                </div>
              )}

              {needsVideoUrl && (
                <div className="sm:col-span-4">
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Film className="size-3.5 text-primary" />
                    {mFormat === "reel"
                      ? "Instagram Reel Video URL (public https:// MP4)"
                      : mFormat === "short"
                        ? "YouTube Short Video URL (https://...)"
                        : "Video URL (https://...)"}
                  </label>
                  <input
                    value={mVideoUrl}
                    onChange={(e) => setMVideoUrl(e.target.value)}
                    placeholder="https://cdn.example.com/clip.mp4"
                    className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs outline-none focus:border-primary"
                  />
                </div>
              )}

              <textarea
                rows={3}
                value={mBody}
                onChange={(e) => setMBody(e.target.value)}
                placeholder="Write post copy, caption, or article summary..."
                className="sm:col-span-3 rounded-lg border border-border bg-card px-3 py-2 text-xs outline-none focus:border-primary"
              />
              <div className="flex flex-col justify-between gap-2">
                <select
                  value={mKind}
                  onChange={(e) => setMKind(e.target.value as "social" | "article" | "newsletter")}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                >
                  <option value="social">Social Post</option>
                  <option value="article">Blog Article</option>
                  <option value="newsletter">Newsletter</option>
                </select>
                <input
                  type="datetime-local"
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={creating} className="flex-1">
                    {creating ? "Scheduling..." : "Add to Queue"}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setManualOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
              {formError && <p className="sm:col-span-4 text-xs text-destructive">{formError}</p>}
            </form>
          )}

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(settings.channel_caps).map(([ch, cap]) => (
              <div key={ch} className="rounded-xl border border-border bg-background/70 p-3">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{ch}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">{cap} / day</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Scheduled &amp; Queued Content ({contentItems.length})</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {contentItems.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              No content items yet. Click &ldquo;Schedule Manual Post&rdquo; or dispatch an AI marketing goal.
            </p>
          ) : (
            groupByDay(contentItems, settings.timezone, now).map((group) => (
              <section key={group.key} className="flex flex-col gap-2">
                <h3 className="pt-2 text-sm font-semibold">{group.label} ({group.items.length})</h3>
                {group.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-sm"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Badge variant="secondary" className="text-[11px]">{item.kind}</Badge>
                  {item.post_format && item.post_format !== "text" && (
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {item.post_format}
                    </Badge>
                  )}
                  {item.media_urls && item.media_urls.length > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground" title={item.media_urls.join(", ")}>
                      <ImageIcon className="size-3" />
                      {item.media_urls.length}
                    </span>
                  )}
                  {item.video_url && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground" title={item.video_url}>
                      <Film className="size-3" />
                    </span>
                  )}
                  <span className="truncate font-medium">{item.title}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{item.channel}</span>
                  <Badge variant="outline">{item.status}</Badge>
                  {item.gate?.passed === false && (
                    <Badge variant="destructive" title={(item.gate.reasons ?? []).join("; ")}>needs edit</Badge>
                  )}
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="size-3" />
                    {item.scheduled_for ? toLocalInput(item.scheduled_for, settings.timezone).replace("T", " ") : "Unscheduled"}
                  </span>
                  {item.status !== "published" && (
                    editingId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="datetime-local"
                          value={dateInput}
                          onChange={(e) => setDateInput(e.target.value)}
                          className="rounded border border-border bg-card px-2 py-1 text-xs"
                        />
                        <Button size="xs" disabled={saving} onClick={() => saveSchedule(item.id)}>
                          Save
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setEditingId(item.id);
                          setDateInput(item.scheduled_for ? toLocalInput(item.scheduled_for, settings.timezone) : "");
                        }}
                      >
                        Reschedule
                      </Button>
                    )
                  )}
                </div>
              </div>
                ))}
              </section>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Clock, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DepartmentSettingsState } from "@/lib/marketing/workspace";

type ContentRow = {
  id: string;
  title: string;
  kind: string;
  channel: string;
  status: string;
  scheduled_for: string | null;
  created_at: string;
};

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
  const [mBody, setMBody] = useState("");
  const [mDate, setMDate] = useState("");
  const [creating, setCreating] = useState(false);

  async function createManualPost(e: React.FormEvent) {
    e.preventDefault();
    if (!mTitle.trim() || !mBody.trim() || !mDate) return;
    setCreating(true);
    await fetch("/api/marketing/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: mTitle.trim(),
        channel: mChannel,
        kind: mKind,
        body: mBody.trim(),
        scheduled_for: mDate,
      }),
    });
    setCreating(false);
    setMTitle("");
    setMBody("");
    setMDate("");
    setManualOpen(false);
    router.refresh();
  }

  async function saveSchedule(id: string) {
    if (!dateInput) return;
    setSaving(true);
    await fetch("/api/marketing/schedule", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, scheduled_for: new Date(dateInput).toISOString() }),
    });
    setSaving(false);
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
              Timezone: {settings.timezone} · Both AI agents and founders can schedule posts into the queue.
            </p>
          </div>
          <div className="flex items-center gap-2">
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
                onChange={(e) => setMChannel(e.target.value)}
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
                value={mKind}
                onChange={(e) => setMKind(e.target.value as "social" | "article" | "newsletter")}
                className="rounded-lg border border-border bg-card px-3 py-1.5 outline-none focus:border-primary"
              >
                <option value="social">Social Post</option>
                <option value="article">Blog Article</option>
                <option value="newsletter">Newsletter</option>
              </select>
              <textarea
                rows={3}
                value={mBody}
                onChange={(e) => setMBody(e.target.value)}
                placeholder="Write post copy or article summary..."
                className="sm:col-span-3 rounded-lg border border-border bg-card px-3 py-2 text-xs outline-none focus:border-primary"
              />
              <div className="flex flex-col justify-between gap-2">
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
            contentItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-sm"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Badge variant="secondary" className="text-[11px]">{item.kind}</Badge>
                  <span className="truncate font-medium">{item.title}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{item.channel}</span>
                  <Badge variant="outline">{item.status}</Badge>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="size-3" />
                    {item.scheduled_for ? new Date(item.scheduled_for).toLocaleString() : "Unscheduled"}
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
                          setDateInput(item.scheduled_for ? item.scheduled_for.slice(0, 16) : "");
                        }}
                      >
                        Reschedule
                      </Button>
                    )
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Clock } from "lucide-react";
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
              Timezone: {settings.timezone} · Automated scheduler enforces daily caps &amp; 4-hour spacing.
            </p>
          </div>
          <Link href="/campaigns" className="text-xs font-medium text-primary hover:underline">
            Manage Campaigns →
          </Link>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(settings.channel_caps).map(([ch, cap]) => (
            <div key={ch} className="rounded-xl border border-border bg-background/70 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{ch}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{cap} / day</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Scheduled &amp; Queued Content ({contentItems.length})</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {contentItems.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              No content items yet. Dispatch a marketing goal above to populate the planner.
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
                        Schedule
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

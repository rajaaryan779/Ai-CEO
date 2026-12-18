"use client";

import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DepartmentSettingsState } from "@/lib/marketing/workspace";

type HandoffRow = {
  id: string;
  from_bot: string;
  to_bot: string;
  summary: string;
  status: string;
  created_at: string;
};

export function CollabLoop({
  settings,
  handoffs,
}: {
  settings: DepartmentSettingsState;
  handoffs: HandoffRow[];
}) {
  const stages = [
    { step: "1. Trigger", title: "CEO or Direct Goal", state: "Ready", desc: "Objective enters Marketing Lead with Messaging House & ODI gaps." },
    { step: "2. Auto-Route", title: "Lead -> Specialist Bot", state: settings.auto_route ? "On" : "Off", desc: "Task routes to Intel, SEO/GEO, Creative, Scheduler, Publisher, or Ads." },
    { step: "3. Collaborate", title: "Inter-Bot Handoffs", state: settings.auto_handoff ? "On" : "Off", desc: "Bots pass briefs, drafts, and scheduled slots downstream automatically." },
    { step: "4. Gate", title: "Claims & Policy Gate", state: "Enforced", desc: "Checks Claims Library, banned phrases, spend caps & approval inbox." },
    { step: "5. Feedback", title: "Analytics -> Intel Loop", state: settings.feedback_loop_enabled ? "On" : "Off", desc: "GA4, GSC & Meta CAPI outcomes feed back into Intel & CEO replanning." },
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <RefreshCw className="size-4 text-amber-400" />
            Automated Collaboration &amp; Feedback Pipeline
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {stages.map((s) => (
            <div key={s.step} className="flex flex-col gap-1.5 rounded-xl border border-border bg-background/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">{s.step}</span>
                <Badge variant="outline" className="text-[10px]">{s.state}</Badge>
              </div>
              <p className="text-sm font-semibold">{s.title}</p>
              <p className="text-xs text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Live Bot-to-Bot Handoff Trace ({handoffs.length})</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {handoffs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              No inter-bot handoffs recorded yet. Dispatch a goal above to watch bots collaborate automatically.
            </p>
          ) : (
            handoffs.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{h.from_bot}</Badge>
                  <span className="text-muted-foreground">→</span>
                  <Badge variant="secondary">{h.to_bot}</Badge>
                  <span>{h.summary}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(h.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Radar, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type MonitorStatus = {
  enabled: boolean;
  interval: string;
  last_run: { at: string; trigger: string | null; summary: string | null } | null;
};

// Intelligence Bot: run the model-free monitoring pass now, or daily.
export function IntelMonitorCard() {
  const [status, setStatus] = useState<MonitorStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  // Set after "Run monitoring now": poll until a run newer than prevAt appears.
  const [waiting, setWaiting] = useState<{ prevAt: string | null; until: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<MonitorStatus | null> {
    const res = await fetch("/api/marketing/intel/monitor").catch(() => null);
    const data = res?.ok ? ((await res.json()) as MonitorStatus) : null;
    if (data) setStatus(data);
    setLoaded(true);
    return data;
  }

  useEffect(() => {
    let alive = true;
    fetch("/api/marketing/intel/monitor")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MonitorStatus | null) => {
        if (!alive) return;
        if (data) setStatus(data);
        setLoaded(true);
      })
      .catch(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(async () => {
      const data = await load();
      const at = data?.last_run?.at ?? null;
      if (at && at !== waiting.prevAt) {
        setWaiting(null);
        setMessage("Monitoring finished.");
      } else if (Date.now() > waiting.until) {
        setWaiting(null);
        setMessage("Still running. Check back later with the refresh button.");
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [waiting]);

  async function send(action: "run" | "enable" | "disable") {
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch("/api/marketing/intel/monitor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? `request failed (${res.status})`);
      return;
    }
    if (action === "run") {
      setMessage("Monitoring started. Results appear here in a few minutes.");
      setWaiting({ prevAt: status?.last_run?.at ?? null, until: Date.now() + 5 * 60_000 });
      return;
    }
    await load();
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="size-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wide">Monitoring</h2>
        </div>
        <button type="button" onClick={() => void load()} className="text-muted-foreground hover:text-foreground" aria-label="Refresh">
          <RefreshCw className="size-3.5" />
        </button>
      </div>
      <p className="mb-3 text-[11px] text-muted-foreground">
        Competitor pages, sitemaps, pricing, news and our own key pages. No model calls; changes are reported to the CEO.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={() => void send("run")} disabled={busy || waiting !== null}>
          {waiting ? "Running…" : "Run monitoring now"}
        </Button>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={status?.enabled ?? false}
            disabled={busy || !status}
            onChange={(e) => void send(e.target.checked ? "enable" : "disable")}
            className="size-4 accent-primary"
          />
          Auto-monitor daily
        </label>
      </div>

      {message && <p className="mt-3 text-xs text-muted-foreground">{message}</p>}
      {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

      <div className="mt-3 rounded-lg border border-border bg-background/70 p-3 text-xs">
        {status?.last_run ? (
          <>
            <p className="text-[10px] text-muted-foreground">
              Last run {new Date(status.last_run.at).toLocaleString()}
              {status.last_run.trigger ? ` · ${status.last_run.trigger}` : ""}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-foreground">{status.last_run.summary}</p>
          </>
        ) : (
          <p className="text-muted-foreground">{loaded ? "No monitoring run yet." : "Loading…"}</p>
        )}
      </div>
    </section>
  );
}

"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseKpiCsv } from "@/lib/kpis/csv";

type Status = { kind: "ok" | "error"; text: string } | null;

async function send(points: unknown, source: "manual" | "csv") {
  const res = await fetch("/api/kpis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, points }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "could not save");
  return body.inserted as number;
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p
      aria-live="polite"
      className={"min-h-5 text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}
    >
      {status?.text}
    </p>
  );
}

export function ManualKpiForm({ metrics }: { metrics: { metric: string; label: string }[] }) {
  const router = useRouter();
  const [metric, setMetric] = useState(metrics[0]?.metric ?? "");
  const [value, setValue] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send({ metric, value, ...(date && { ts: date }) }, "manual");
      setStatus({ kind: "ok", text: `Saved ${metric} = ${value}` });
      setValue("");
      setDate("");
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kpi-metric">Metric</Label>
          <Input
            id="kpi-metric"
            list="kpi-metric-options"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            required
          />
          <datalist id="kpi-metric-options">
            {metrics.map((m) => (
              <option key={m.metric} value={m.metric}>
                {m.label}
              </option>
            ))}
          </datalist>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kpi-value">Value</Label>
          <Input
            id="kpi-value"
            type="number"
            step="any"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="kpi-date">Date (optional)</Label>
          <Input id="kpi-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

const TEMPLATE =
  "metric,value,date\nleads_per_week,42,2026-11-20\nqualified_leads_per_week,14,2026-11-20\nrevenue_booked_usd,18500,2026-11-20\n";

export function CsvKpiUpload() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    setStatus(null);
    try {
      const parsed = parseKpiCsv(await file.text());
      if (!parsed.ok) throw new Error(parsed.error);
      const inserted = await send(parsed.rows, "csv");
      setStatus({ kind: "ok", text: `Uploaded ${inserted} data points from ${file.name}` });
      formRef.current?.reset();
      setFile(null);
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="kpi-file">CSV file</Label>
        <Input
          id="kpi-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          required
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Columns: <code className="rounded bg-muted px-1">metric,value,date</code>. The date is optional; leave
        commas out of numbers.{" "}
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
          download="kpi-template.csv"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Download a template
        </a>
      </p>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving || !file}>
          {saving ? "Uploading…" : "Upload"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

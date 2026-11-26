"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Status = { kind: "ok" | "error"; text: string } | null;
type Option = { value: string; label: string };

const fieldClass =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function send(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "something went wrong");
  return json;
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p aria-live="polite" className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}>
      {status?.text}
    </p>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const EMPTY = {
  name: "",
  goal: "",
  audience: "",
  segment: "",
  pillar: "",
  message: "",
  channels: "",
  offer: "",
  budget_usd: "0",
  tier: "2",
  target_metric: "",
  target_value: "",
  no_result_value: "",
  end_date: "",
};

export function CampaignBriefForm({ metrics }: { metrics: Option[] }) {
  const router = useRouter();
  const [f, setF] = useState({ ...EMPTY, target_metric: metrics[0]?.value ?? "" });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/campaigns", {
        ...f,
        channels: f.channels.split(",").map((c) => c.trim()).filter(Boolean),
        offer: f.offer || undefined,
        no_result_value: f.no_result_value === "" ? undefined : f.no_result_value,
        // The campaign runs to the end of the chosen day.
        end_date: f.end_date ? new Date(`${f.end_date}T23:59:59`).toISOString() : "",
      });
      setF({ ...EMPTY, target_metric: f.target_metric });
      setStatus({ kind: "ok", text: "Draft saved. Approve it below to hand it to the CEO." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="c-name" label="Name">
          <Input id="c-name" value={f.name} onChange={set("name")} required />
        </Field>
        <Field id="c-tier" label="Launch tier" hint="1 new product or segment, 2 meaningful feature, 3 small improvement">
          <select id="c-tier" className={`h-8 ${fieldClass} py-0`} value={f.tier} onChange={set("tier")}>
            <option value="1">Tier 1</option>
            <option value="2">Tier 2</option>
            <option value="3">Tier 3</option>
          </select>
        </Field>
      </div>
      <Field id="c-goal" label="Goal">
        <textarea id="c-goal" className={`min-h-16 ${fieldClass}`} value={f.goal} onChange={set("goal")} required />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="c-audience" label="Audience">
          <Input id="c-audience" value={f.audience} onChange={set("audience")} required />
        </Field>
        <Field id="c-segment" label="Segment" hint="From the messaging house">
          <Input id="c-segment" value={f.segment} onChange={set("segment")} required />
        </Field>
        <Field id="c-pillar" label="Pillar" hint="From the messaging house">
          <Input id="c-pillar" value={f.pillar} onChange={set("pillar")} required />
        </Field>
      </div>
      <Field id="c-message" label="One message">
        <Input id="c-message" value={f.message} onChange={set("message")} required />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="c-channels" label="Channels" hint="Comma separated, e.g. LinkedIn, newsletter">
          <Input id="c-channels" value={f.channels} onChange={set("channels")} />
        </Field>
        <Field id="c-offer" label="Offer (optional)">
          <Input id="c-offer" value={f.offer} onChange={set("offer")} />
        </Field>
        <Field id="c-budget" label="Budget (USD)">
          <Input id="c-budget" type="number" min={0} step="any" inputMode="decimal" value={f.budget_usd} onChange={set("budget_usd")} required />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Field id="c-metric" label="Target metric">
          <select id="c-metric" className={`h-8 ${fieldClass} py-0`} value={f.target_metric} onChange={set("target_metric")}>
            {metrics.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="c-target" label="Target value">
          <Input id="c-target" type="number" step="any" inputMode="decimal" value={f.target_value} onChange={set("target_value")} required />
        </Field>
        <Field id="c-floor" label="No-result floor" hint="Halfway below this, you get an alert">
          <Input id="c-floor" type="number" step="any" inputMode="decimal" value={f.no_result_value} onChange={set("no_result_value")} />
        </Field>
        <Field id="c-end" label="End date">
          <Input id="c-end" type="date" value={f.end_date} onChange={set("end_date")} required />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save draft"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function CampaignActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"approve" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "approve" | "cancel") {
    if (action === "cancel" && !window.confirm("Cancel this campaign? Its queued tasks stop.")) return;
    setBusy(action);
    setError(null);
    try {
      await send(`/api/campaigns/${id}`, { action });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex gap-2">
        {status === "draft" && (
          <Button size="sm" onClick={() => act("approve")} disabled={busy !== null}>
            {busy === "approve" ? "Planning…" : "Approve"}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => act("cancel")} disabled={busy !== null}>
          {busy === "cancel" ? "Cancelling…" : "Cancel"}
        </Button>
      </div>
      {error && (
        <p aria-live="polite" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

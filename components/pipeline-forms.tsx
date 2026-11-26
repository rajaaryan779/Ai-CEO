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

const EMPTY = { name: "", email: "", company: "", role: "", consent_basis: "", source_url: "", deal_value_usd: "" };

export function AddContactForm({ consentBases }: { consentBases: Option[] }) {
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const { deal } = await send("/api/sales/contacts", f);
      setF(EMPTY);
      setStatus({ kind: "ok", text: deal ? "Contact added and a deal opened in Qualified." : "Contact added." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-name">Name</Label>
          <Input id="p-name" value={f.name} onChange={set("name")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-email">Work email</Label>
          <Input id="p-email" type="email" value={f.email} onChange={set("email")} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-company">Company</Label>
          <Input id="p-company" value={f.company} onChange={set("company")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-role">Role</Label>
          <Input id="p-role" value={f.role} onChange={set("role")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-consent">Consent basis</Label>
          <select id="p-consent" className={`h-8 ${fieldClass} py-0`} value={f.consent_basis} onChange={set("consent_basis")} required>
            <option value="" disabled>
              Choose one
            </option>
            {consentBases.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-source">Source URL</Label>
          <Input
            id="p-source"
            type="url"
            value={f.source_url}
            onChange={set("source_url")}
            required={f.consent_basis === "published_work_email"}
            placeholder="Where the email was published"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="p-value">Deal value (USD, optional)</Label>
          <Input id="p-value" type="number" min={0} step="any" inputMode="decimal" value={f.deal_value_usd} onChange={set("deal_value_usd")} />
          <p className="text-xs text-muted-foreground">Fill it in to open a deal in Qualified</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Add contact"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

// Evidence is not marked required on purpose: the server's exit-criteria check
// decides, and its refusal is shown here in plain words.
export function MoveDealForm({ dealId, next, lostReasons }: { dealId: string; next: Option | null; lostReasons: Option[] }) {
  const router = useRouter();
  const [stage, setStage] = useState(next?.value ?? "closed_lost");
  const [evidence, setEvidence] = useState("");
  const [lostReason, setLostReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const lost = stage === "closed_lost";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      await send(`/api/sales/deals/${dealId}`, { stage, evidence, lost_reason: lost ? lostReason : undefined });
      setEvidence("");
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 pt-2">
      <select
        aria-label="Move to"
        className={`h-8 ${fieldClass} py-0`}
        value={stage}
        onChange={(e) => setStage(e.target.value)}
      >
        {next && <option value={next.value}>Move to {next.label}</option>}
        <option value="closed_lost">Close as lost</option>
      </select>
      {lost ? (
        <select
          aria-label="Lost reason"
          className={`h-8 ${fieldClass} py-0`}
          value={lostReason}
          onChange={(e) => setLostReason(e.target.value)}
        >
          <option value="">Lost reason</option>
          {lostReasons.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <textarea
          aria-label="Evidence"
          className={`min-h-16 ${fieldClass}`}
          placeholder="What did the buyer do?"
          value={evidence}
          onChange={(e) => setEvidence(e.target.value)}
        />
      )}
      <Button type="submit" size="sm" disabled={busy} className="w-fit">
        {busy ? "Moving…" : "Move deal"}
      </Button>
      {status && <StatusLine status={status} />}
    </form>
  );
}

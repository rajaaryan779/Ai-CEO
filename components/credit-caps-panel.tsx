"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type CreditPolicyRow = {
  id?: string;
  scope_type: "company" | "department" | "agent";
  scope_id: string;
  window_kind: "daily" | "calendar_month_utc" | "lifetime";
  amount_cents: number;
  warn_percent: number;
  hard_stop_enabled: boolean;
  observed_cents: number;
};

const SCOPE_OPTIONS: Array<{ value: string; label: string; scope_type: "company" | "department" | "agent"; scope_id: string }> = [
  { value: "company:*", label: "Company-wide (All Agents)", scope_type: "company", scope_id: "*" },
  { value: "agent:ceo", label: "ACEO (AI CEO)", scope_type: "agent", scope_id: "ceo" },
  { value: "agent:cfo", label: "CFO", scope_type: "agent", scope_id: "cfo" },
  { value: "agent:coo", label: "COO", scope_type: "agent", scope_id: "coo" },
  { value: "agent:chief_of_staff", label: "Chief of Staff", scope_type: "agent", scope_id: "chief_of_staff" },
  { value: "department:marketing", label: "Marketing Department", scope_type: "department", scope_id: "marketing" },
  { value: "department:sales", label: "Sales Department", scope_type: "department", scope_id: "sales" },
  { value: "agent:marketing:intel", label: "Marketing · Intelligence Bot", scope_type: "agent", scope_id: "marketing:intel" },
  { value: "agent:marketing:seo", label: "Marketing · SEO / GEO Bot", scope_type: "agent", scope_id: "marketing:seo" },
  { value: "agent:marketing:creative", label: "Marketing · Creative Bot", scope_type: "agent", scope_id: "marketing:creative" },
  { value: "agent:marketing:publisher", label: "Marketing · Publisher Bot", scope_type: "agent", scope_id: "marketing:publisher" },
  { value: "agent:marketing:analytics", label: "Marketing · Ads & Analytics Bot", scope_type: "agent", scope_id: "marketing:analytics" },
];

export function CreditCapsPanel({ policies }: { policies: CreditPolicyRow[] }) {
  const router = useRouter();
  const [target, setTarget] = useState("agent:ceo");
  const [windowKind, setWindowKind] = useState<"lifetime" | "daily" | "calendar_month_utc">("lifetime");
  const [amountUsd, setAmountUsd] = useState("5");
  const [saving, setSaving] = useState(false);

  async function addCap(e: React.FormEvent) {
    e.preventDefault();
    const opt = SCOPE_OPTIONS.find((o) => o.value === target);
    if (!opt) return;
    setSaving(true);
    await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope_type: opt.scope_type,
        scope_id: opt.scope_id,
        window_kind: windowKind,
        amount_usd: Number(amountUsd) || 0,
        warn_percent: 80,
        hard_stop_enabled: true,
      }),
    });
    setSaving(false);
    router.refresh();
  }

  async function removeCap(id: string) {
    await fetch(`/api/budgets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Assign exact credit caps (e.g. a $5 lifetime credit on ACEO or any department/bot). Warns at 80% and hard-stops at 100% until topped up.
      </p>

      <form onSubmit={addCap} className="grid gap-2 sm:grid-cols-4">
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          className="sm:col-span-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
        >
          {SCOPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          value={windowKind}
          onChange={(e) => setWindowKind(e.target.value as "lifetime" | "daily" | "calendar_month_utc")}
          className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
        >
          <option value="lifetime">Lifetime Credit</option>
          <option value="daily">Daily Cap</option>
          <option value="calendar_month_utc">Monthly (UTC)</option>
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            step="0.5"
            min="0"
            value={amountUsd}
            onChange={(e) => setAmountUsd(e.target.value)}
            placeholder="5.00"
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums outline-none focus:border-primary"
          />
          <Button type="submit" size="sm" disabled={saving} className="gap-1">
            <Plus className="size-3.5" /> Set
          </Button>
        </div>
      </form>

      {policies.length > 0 && (
        <div className="flex flex-col gap-2">
          {policies.map((p) => {
            const pct = p.amount_cents > 0 ? Math.min(100, Math.round((p.observed_cents / p.amount_cents) * 100)) : 0;
            const hit = p.observed_cents >= p.amount_cents && p.amount_cents > 0;
            return (
              <div key={p.id ?? `${p.scope_type}:${p.scope_id}:${p.window_kind}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{p.scope_type}</Badge>
                  <span className="font-medium">{p.scope_id}</span>
                  <Badge variant="secondary" className="text-[11px]">{p.window_kind}</Badge>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className={hit ? "font-semibold text-destructive" : "text-muted-foreground"}>
                    ${(p.observed_cents / 100).toFixed(2)} / ${(p.amount_cents / 100).toFixed(2)} ({pct}%)
                  </span>
                  {p.id && (
                    <Button size="icon-xs" variant="ghost" onClick={() => removeCap(p.id!)} aria-label="Delete credit cap">
                      <Trash2 className="size-3.5 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

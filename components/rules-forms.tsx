"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Status = { kind: "ok" | "error"; text: string } | null;
type ScopeGroup = { label: string; options: { value: string; label: string }[] };

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base md:text-sm dark:bg-input/30";

function StatusLine({ status }: { status: Status }) {
  return (
    <p
      aria-live="polite"
      className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}
    >
      {status?.text}
    </p>
  );
}

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "could not save");
  return json;
}

export function AddRuleForm({ groups }: { groups: ScopeGroup[] }) {
  const router = useRouter();
  const [rule, setRule] = useState("");
  const [scope, setScope] = useState("*");
  const [action, setAction] = useState("require_approval");
  const [amount, setAmount] = useState("");
  const [phrases, setPhrases] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const bannedPhrases = phrases
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/rules", "POST", {
        rule,
        scope,
        action,
        ...(amount.trim() !== "" && { max_amount_usd: Number(amount) }),
        ...(bannedPhrases.length > 0 && { banned_phrases: bannedPhrases }),
      });
      setRule("");
      setAmount("");
      setPhrases("");
      setStatus({ kind: "ok", text: "Rule added. It applies to the next action." });
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rule-text">Rule, in your words</Label>
        <Input
          id="rule-text"
          placeholder="e.g. Legal must always ask me first"
          value={rule}
          onChange={(e) => setRule(e.target.value)}
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rule-scope">Applies to</Label>
          <select id="rule-scope" className={selectClass} value={scope} onChange={(e) => setScope(e.target.value)}>
            {groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rule-action">Effect</Label>
          <select id="rule-action" className={selectClass} value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="require_approval">Needs my approval</option>
            <option value="deny">Blocked</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rule-amount">Only above ($, optional)</Label>
          <Input
            id="rule-amount"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rule-phrases">Banned phrases (comma separated, optional)</Label>
        <Input
          id="rule-phrases"
          placeholder="e.g. revolutionary, best in class, guaranteed"
          value={phrases}
          onChange={(e) => setPhrases(e.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Leave the amount and phrases empty to apply the rule every time. Amounts apply to actions that spend money,
        like discounts. Phrases apply to public content: the rule applies when a draft uses one (whole words, any
        case). Pair them with Applies to: Public content.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Adding…" : "Add rule"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function DeleteRuleButton({ id, rule }: { id: string; rule: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!window.confirm(`Remove the rule "${rule}"?`)) return;
    setPending(true);
    try {
      await send(`/api/rules?id=${encodeURIComponent(id)}`, "DELETE");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        className="h-7 border-destructive px-2 text-xs text-destructive hover:bg-destructive/10"
        onClick={remove}
        disabled={pending}
        aria-label={`Remove rule: ${rule}`}
      >
        {pending ? "Removing…" : "Remove"}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}

export function GovernanceForm({
  dailyCap,
  ttlHours,
  agents,
}: {
  dailyCap: number;
  ttlHours: number;
  agents: { id: string; name: string; budget: number | null; spentToday: number }[];
}) {
  const router = useRouter();
  const [cap, setCap] = useState(String(dailyCap));
  const [ttl, setTtl] = useState(String(ttlHours));
  const [budgets, setBudgets] = useState<Record<string, string>>(
    Object.fromEntries(agents.map((a) => [a.id, a.budget === null ? "" : String(a.budget)])),
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/governance", "PUT", {
        daily_cap_usd: Number(cap),
        approval_ttl_hours: Number(ttl),
        agent_budgets: Object.fromEntries(
          Object.entries(budgets).map(([id, v]) => [id, v.trim() === "" ? null : Number(v)]),
        ),
      });
      setStatus({ kind: "ok", text: "Saved. New limits apply to the next action." });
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
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="gov-cap">Daily model spend cap, all agents ($)</Label>
          <Input
            id="gov-cap"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="gov-ttl">Approvals expire after (hours)</Label>
          <Input
            id="gov-ttl"
            type="number"
            min={1}
            max={720}
            step={1}
            inputMode="numeric"
            value={ttl}
            onChange={(e) => setTtl(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Daily budget per agent ($, empty = only the shared cap)</p>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <Label htmlFor={`budget-${a.id}`} className="w-36 shrink-0 text-sm font-normal">
                {a.name}
              </Label>
              <Input
                id={`budget-${a.id}`}
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                className="w-24"
                value={budgets[a.id] ?? ""}
                onChange={(e) => setBudgets((b) => ({ ...b, [a.id]: e.target.value }))}
              />
              <span className="tabular-nums text-xs text-muted-foreground">${a.spentToday.toFixed(2)} today</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save budgets and limits"}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

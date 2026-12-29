"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KPIS } from "@/lib/kpis/metrics";

const NO_METRIC = "n/a";

// Hands the CEO a goal or task in plain words; a target number is optional.
export function CeoGoalForm({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [metric, setMetric] = useState(NO_METRIC);
  const [target, setTarget] = useState("");
  const [planning, setPlanning] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPlanning(true);
    setStatus(null);
    try {
      const res = await fetch("/api/objectives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, target_metric: metric, target_value: metric === NO_METRIC ? 0 : Number(target) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "the CEO could not plan this");
      const n = body.tasks?.length ?? 0;
      setStatus({ kind: "ok", text: `Planned ${n} task${n === 1 ? "" : "s"} and handed them out.` });
      setText("");
      setMetric(NO_METRIC);
      setTarget("");
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setPlanning(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ceo-goal">What should the company get done?</Label>
        <textarea
          id="ceo-goal"
          rows={3}
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Get 20 qualified leads for our taxi app this month"
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5 sm:w-56">
          <Label htmlFor="ceo-metric">Target number (optional)</Label>
          <select
            id="ceo-metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          >
            <option value={NO_METRIC}>No number</option>
            {KPIS.map((k) => (
              <option key={k.metric} value={k.metric}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        {metric !== NO_METRIC && (
          <div className="flex flex-col gap-1.5 sm:w-32">
            <Label htmlFor="ceo-target">Target value</Label>
            <Input id="ceo-target" type="number" step="any" required value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
        )}
        <Button type="submit" disabled={planning || paused} className="sm:ml-auto">
          {planning ? "CEO is planning…" : "Give it to the CEO"}
        </Button>
      </div>
      <p aria-live="polite" className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-muted-foreground")}>
        {status?.text ?? (paused ? "Agents are paused. Resume them to plan new work." : planning ? "This usually takes about a minute." : "")}
      </p>
    </form>
  );
}

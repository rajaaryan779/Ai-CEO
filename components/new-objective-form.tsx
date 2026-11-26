"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { KPIS } from "@/lib/kpis/metrics";

export function NewObjectiveForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [targetMetric, setTargetMetric] = useState("qualified_leads_per_week");
  const [targetValue, setTargetValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/objectives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          target_metric: targetMetric,
          target_value: Number(targetValue),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "failed to create objective");
      setText("");
      setTargetMetric("qualified_leads_per_week");
      setTargetValue("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardContent className="py-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="text">Objective</Label>
            <Input
              id="text"
              placeholder="Grow MRR 20% in 30 days"
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
            />
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-52">
            <Label htmlFor="metric">Target metric</Label>
            <select
              id="metric"
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
              value={targetMetric}
              onChange={(e) => setTargetMetric(e.target.value)}
            >
              {KPIS.map((k) => (
                <option key={k.metric} value={k.metric}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-32">
            <Label htmlFor="value">Target value</Label>
            <Input
              id="value"
              type="number"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Planning…" : "Create & plan"}
          </Button>
        </form>
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

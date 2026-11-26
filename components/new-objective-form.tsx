"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

export function NewObjectiveForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [targetMetric, setTargetMetric] = useState("mrr");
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
      setTargetMetric("mrr");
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
          <div className="flex w-full flex-col gap-1.5 sm:w-40">
            <Label htmlFor="metric">Target metric</Label>
            <Input
              id="metric"
              value={targetMetric}
              onChange={(e) => setTargetMetric(e.target.value)}
              required
            />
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

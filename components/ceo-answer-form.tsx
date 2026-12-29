"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

// The founder's side of the loop: answer the CEO (or just ask it to look again), and it
// reviews the goal with that answer in hand.
export function CeoAnswerForm({ goalId, asked }: { goalId: string; asked: boolean }) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/objectives/${goalId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "could not start the review");
      setNote("");
      setStatus({ kind: "ok", text: "The CEO is reading the results. Its answer appears here in a few minutes." });
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <Label htmlFor={`answer-${goalId}`}>{asked ? "Answer the CEO" : "Tell the CEO something (optional)"}</Label>
      <textarea
        id={`answer-${goalId}`}
        rows={2}
        maxLength={2000}
        required={asked}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p aria-live="polite" className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-muted-foreground")}>
          {status?.text}
        </p>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Starting…" : asked ? "Send answer" : "Review now"}
        </Button>
      </div>
    </form>
  );
}

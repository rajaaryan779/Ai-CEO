"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// Starts a review in the background; the report appears on the page through the live refresh.
export function RunExecutivesButton({
  endpoint = "/api/executives/run",
  label = "Run executive review",
  started = "Started. Each report appears here as it lands (about a minute each).",
}: {
  endpoint?: string;
  label?: string;
  started?: string;
}) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function run() {
    setPending(true);
    setStatus(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "could not start the review");
      setStatus({ kind: "ok", text: started });
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p
        aria-live="polite"
        className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-muted-foreground")}
      >
        {status?.text}
      </p>
      <Button size="sm" onClick={run} disabled={pending}>
        {pending ? "Starting…" : label}
      </Button>
    </div>
  );
}

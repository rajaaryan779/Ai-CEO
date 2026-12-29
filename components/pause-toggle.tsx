"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function PauseToggle({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function toggle() {
    setPending(true);
    try {
      await fetch("/api/business/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused: !paused }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      size="sm"
      variant={paused ? "default" : "outline"}
      className={paused ? undefined : "border-destructive text-destructive hover:bg-destructive/10"}
      onClick={toggle}
      disabled={pending}
    >
      {pending ? "…" : paused ? "Resume agents" : "Pause all agents"}
    </Button>
  );
}

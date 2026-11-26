"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RunTaskButton({ taskId }: { taskId: string }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    try {
      await fetch(`/api/tasks/${taskId}/run`, { method: "POST" });
      router.refresh();
    } finally {
      setRunning(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={run} disabled={running}>
      {running ? "Running…" : "Run"}
    </Button>
  );
}

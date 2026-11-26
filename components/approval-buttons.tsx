"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

// reviewers: set when the business is regulated and this is a public draft, so
// approving needs an expert reviewer's sign-off (lib/policy/sign-off.ts).
export function ApprovalButtons({ taskId, reviewers }: { taskId: string; reviewers?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [reviewer, setReviewer] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    setPending(action);
    setError(null);
    try {
      const res = await fetch(`/api/tasks/${taskId}/${action}`, {
        method: "POST",
        ...(action === "approve" &&
          reviewer && { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reviewer_id: reviewer }) }),
      });
      if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? "something went wrong");
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  const needsReviewer = reviewers !== undefined;
  return (
    <div className="flex flex-col gap-2">
      {needsReviewer &&
        (reviewers.length ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`signoff-${taskId}`} className="text-xs">
              Sign off as
            </Label>
            <select
              id={`signoff-${taskId}`}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-base md:text-sm dark:bg-input/30"
              value={reviewer}
              onChange={(e) => setReviewer(e.target.value)}
            >
              <option value="">Choose an expert reviewer</option>
              {reviewers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="max-w-56 text-xs text-attention">
            Needs an expert reviewer&apos;s sign-off, and no one is marked expert reviewer yet.{" "}
            <Link href="/team" className="underline underline-offset-2">
              Mark one on the Team page
            </Link>
          </p>
        ))}
      <div className="flex gap-1.5">
        <Button size="sm" onClick={() => decide("approve")} disabled={pending !== null || (needsReviewer && !reviewer)}>
          {pending === "approve" ? "Approving…" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-destructive text-destructive hover:bg-destructive/10"
          onClick={() => decide("reject")}
          disabled={pending !== null}
        >
          {pending === "reject" ? "Rejecting…" : "Reject"}
        </Button>
      </div>
      {error && <p className="max-w-56 text-xs text-destructive">{error}</p>}
    </div>
  );
}

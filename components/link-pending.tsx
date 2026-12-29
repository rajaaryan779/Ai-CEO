"use client";

import { useLinkStatus } from "next/link";

// Inside a <Link>: shows the click was received while the next page loads. In development
// a page's first open is compiled, which can take a minute with nothing else on screen.
export function LinkPending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();
  return pending ? (
    <span role="status" className="animate-pulse font-medium text-primary">
      opening…
    </span>
  ) : (
    children
  );
}

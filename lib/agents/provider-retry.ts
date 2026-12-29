import { guardedFetch } from "../net/outbound.ts";

// Providers answer 429/502/503/504 when briefly overloaded. Wait and try again instead of
// failing the whole task; any other answer goes straight back to the caller.

const BUSY = new Set([429, 502, 503, 504]);
export const RETRY_WAITS_MS = [5_000, 15_000, 40_000];

export async function fetchWhenBusy(url: string, init: RequestInit, waits: readonly number[] = RETRY_WAITS_MS): Promise<Response> {
  for (const wait of waits) {
    const res = await guardedFetch(url, init);
    if (!BUSY.has(res.status)) return res;
    await res.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, wait));
    init.signal?.throwIfAborted();
  }
  return guardedFetch(url, init);
}

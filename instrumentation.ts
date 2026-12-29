// Runs once when the Next.js server starts (dev and production).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Local SearXNG web search for the Intelligence Bot (see lib/intelligence/searxng-autostart.ts).
    const { searxngReady } = await import("@/lib/intelligence/searxng-autostart");
    // In development it waits, so it does not fight the first page compile for the disk.
    // A search that comes earlier starts it at once.
    const start = () => void searxngReady().catch((err) => console.warn("[searxng]", err));
    if (process.env.NODE_ENV === "development") setTimeout(start, 90_000).unref();
    else start();

    // Netlify calls the sweep on a schedule; anywhere else this process does. JOBS_SWEEP=0 turns it off.
    const { isServerless } = await import("@/lib/jobs/secret");
    if (!isServerless() && process.env.JOBS_SWEEP !== "0") {
      let running = false;
      setInterval(async () => {
        if (running) return;
        running = true;
        try {
          const { sweep } = await import("@/lib/jobs/sweep");
          await sweep();
        } catch (err) {
          console.warn("[sweep]", (err as Error).message);
        } finally {
          running = false;
        }
      }, 15 * 60_000).unref();
    }
  }
}

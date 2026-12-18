// Runs once when the Next.js server starts (dev and production).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Local SearXNG web search for the Intelligence Bot (see lib/intelligence/searxng-autostart.ts).
    const { ensureLocalSearxng } = await import("@/lib/intelligence/searxng-autostart");
    await ensureLocalSearxng();
  }
}

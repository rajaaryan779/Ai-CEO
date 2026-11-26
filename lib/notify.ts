// Posts a short message to NOTIFY_WEBHOOK_URL (a Slack or Discord incoming webhook,
// a Zapier/Make/n8n catch hook, ...). "text" is what Slack shows; "content" is what
// Discord shows; the rest is there for automation tools.
// Never throws: a missing or broken webhook must not stop agents working.
// `to` is one person's name or several (e.g. every expert reviewer).
export async function notify(event: { type: string; title: string; detail: string; to?: string | string[] | null }) {
  const url = process.env.NOTIFY_WEBHOOK_URL;
  if (!url) return false;
  const to = [event.to ?? []].flat().filter(Boolean);
  const message = `${to.map((n) => `@${n} `).join("")}${event.title}\n${event.detail}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: message, content: message, ...event, app: "Ai-CEO" }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

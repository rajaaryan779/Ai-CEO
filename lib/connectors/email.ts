// Newsletter sending via Resend's batch endpoint (up to 100 emails per call):
//   https://resend.com/docs/api-reference/emails/send-batch-emails
// One-click unsubscribe headers (List-Unsubscribe + List-Unsubscribe-Post):
//   https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails
// Dry run (no network) until RESEND_API_KEY and NEWSLETTER_FROM are both set.

export type NewsletterEmail = { to: string; subject: string; html: string; text: string; unsubscribeUrl: string };

export type SendResult =
  | { dry_run: true; would_send: { count: number; from: string | null; subject: string; to: string[] } }
  | { dry_run: false; sent: number; ids: string[] };

export const emailLive = () => Boolean(process.env.RESEND_API_KEY && process.env.NEWSLETTER_FROM);

// idempotencyKey: the same edition re-sent within 24h is not delivered twice.
export async function sendNewsletterEmails(emails: NewsletterEmail[], idempotencyKey: string): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NEWSLETTER_FROM; // e.g. "Acme <news@acme.com>", a domain verified in Resend
  if (!key || !from) {
    return {
      dry_run: true,
      would_send: { count: emails.length, from: from ?? null, subject: emails[0]?.subject ?? "", to: emails.map((e) => e.to) },
    };
  }

  const ids: string[] = [];
  for (let i = 0; i < emails.length; i += 100) {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${idempotencyKey}-${i / 100}`,
      },
      body: JSON.stringify(
        emails.slice(i, i + 100).map((e) => ({
          from,
          to: [e.to],
          subject: e.subject,
          html: e.html,
          text: e.text,
          headers: {
            "List-Unsubscribe": `<${e.unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        })),
      ),
      signal: AbortSignal.timeout(30000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      // ponytail: earlier batches already went out; the idempotency key makes a retry safe within 24h.
      throw new Error(`Resend refused batch ${i / 100} after ${ids.length} sent (${res.status}): ${JSON.stringify(body).slice(0, 300)}`);
    }
    ids.push(...((body?.data ?? []) as { id: string }[]).map((d) => d.id));
  }
  return { dry_run: false, sent: ids.length, ids };
}

import { getSupabase } from "@/lib/supabase/server";
import { verifyUnsubscribe } from "@/lib/connectors/unsubscribe";

// The link in every newsletter footer, and the one-click List-Unsubscribe target
// (GET shows a page, POST is the mail client's one-click request):
// https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails
async function unsubscribe(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const who = verifyUnsubscribe(token, process.env.UNSUBSCRIBE_SECRET ?? "");
  if (!who) return { status: 400, message: "This unsubscribe link is not valid. Reply to the email and we will remove you by hand." };

  // Unique on (business_id, lower(email)): a second click (23505) is already done, not an error.
  const { error } = await getSupabase()
    .from("email_suppressions")
    .insert({ business_id: who.businessId, email: who.email, reason: "unsubscribe" });
  if (error && error.code !== "23505") {
    return { status: 500, message: "Something went wrong. Please try the link again in a minute." };
  }
  return { status: 200, message: "You're unsubscribed. You won't get these emails any more." };
}

const page = (message: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
  `<title>Unsubscribe</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem">` +
  `<p>${message}</p></body></html>`;

export async function GET(request: Request) {
  const { status, message } = await unsubscribe(request);
  return new Response(page(message), { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function POST(request: Request) {
  const { status } = await unsubscribe(request);
  return new Response(null, { status });
}

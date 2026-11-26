// Draft tools save a real content_items row (status "draft") from a template,
// with no model call; the publish gate (lib/policy/check.ts) reads that text
// before anything goes public. Publish tools use lib/connectors/*, which run
// as a dry run (no network) until the service keys are set.

import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { parseProfile } from "@/lib/company/profile";
import { postToLinkedIn } from "@/lib/connectors/linkedin";
import { emailLive, sendNewsletterEmails } from "@/lib/connectors/email";
import { newsletterRecipients, signUnsubscribe } from "@/lib/connectors/unsubscribe";
import { postCommunityReply } from "@/lib/connectors/community";
import { assertSignedOff } from "@/lib/policy/expert-review";

export type ToolResult = { status: "ok"; summary: string; data: Record<string, unknown> };

async function saveDraft(
  ctx: ToolCtx | undefined,
  item: { kind: "social" | "newsletter" | "press" | "community_reply"; channel: string; title: string; body: string },
) {
  if (!ctx) throw new Error("draft tools need the business and task they run for");
  const { data, error } = await getSupabase()
    .from("content_items")
    .insert({ business_id: ctx.businessId, task_id: ctx.taskId, department: "marketing", status: "draft", ...item })
    .select("id")
    .single();
  if (error) throw new Error(`could not save the draft: ${error.message}`);
  return data.id as string;
}

export async function draft_social_post(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const platform = String(params.platform ?? "linkedin");
  const topic = String(params.topic ?? "untitled topic");
  const body =
    `${topic}\n\n` +
    `Here is what changed for our customers and why it matters to the way you work.\n\n` +
    `Tell us what you think in the comments.`;
  const contentId = await saveDraft(ctx, { kind: "social", channel: platform, title: topic, body });
  return {
    status: "ok",
    summary: `Drafted a ${platform} post on "${topic}"`,
    data: { content_id: contentId, platform, topic },
  };
}

export async function draft_newsletter(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const topic = String(params.topic ?? "untitled topic");
  const audience = String(params.audience ?? "all customers");
  const body =
    `Hi there,\n\n` +
    `This edition is about ${topic}.\n\n` +
    `What is new: a short summary of the update.\n` +
    `Why it matters to you: how it saves you time.\n` +
    `What to do next: reply to this email with your questions.\n\n` +
    `Thanks for reading.`;
  const contentId = await saveDraft(ctx, { kind: "newsletter", channel: "email", title: topic, body });
  return {
    status: "ok",
    summary: `Drafted a newsletter on "${topic}" for ${audience}`,
    data: { content_id: contentId, topic, audience },
  };
}

export async function draft_press_release(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const headline = String(params.headline ?? "untitled announcement");
  const body =
    `FOR IMMEDIATE RELEASE\n\n${headline}\n\n` +
    `What was announced, who it is for and when it is available.\n\n` +
    `A quote from the founder.\n\n` +
    `Media contact: to be added by a person before sending.`;
  const contentId = await saveDraft(ctx, { kind: "press", channel: "press", title: headline, body });
  return {
    status: "ok",
    summary: `Drafted a press release: "${headline}"`,
    data: { content_id: contentId, headline },
  };
}

// channel holds the thread the reply goes to; title holds the question it answers.
export async function draft_community_reply(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const thread = String(params.thread ?? "general");
  const question = String(params.question ?? "a question from the community");
  const body =
    `Thanks for asking about ${question}.\n\n` +
    `Here is the short answer, and the steps to try first.\n\n` +
    `If that does not solve it, reply here and we will help.`;
  const contentId = await saveDraft(ctx, { kind: "community_reply", channel: thread, title: question, body });
  return {
    status: "ok",
    summary: `Drafted a community reply in ${thread} to "${question}"`,
    data: { content_id: contentId, thread, question },
  };
}

const MAX_POSTS_PER_CHANNEL_PER_DAY = 2; // docs/departments/marketing.md §7

// Only an approved draft goes out; the publish gate and the founder's approval
// (lib/policy/check.ts, resolveApproval) set "approved" before this runs.
// A regulated business also needs an expert reviewer's sign-off (reviewed_by).
async function approvedItem(params: Record<string, unknown>, ctx: ToolCtx | undefined, kind: string, tool: string) {
  if (!ctx) throw new Error("publish tools need the business and task they run for");
  const contentId = String(params.content_id ?? "");
  const { data: item } = await getSupabase()
    .from("content_items")
    .select("id, kind, channel, title, body, status, reviewed_by")
    .eq("id", contentId)
    .eq("business_id", ctx.businessId)
    .maybeSingle();
  if (!item) throw new Error(`no draft with id ${contentId}`);
  if (item.kind !== kind) throw new Error(`draft is a ${item.kind}, not a ${kind}`);
  if (item.status !== "approved") throw new Error(`draft is ${item.status}, not approved`);
  try {
    await assertSignedOff(ctx.businessId, item.reviewed_by);
  } catch (err) {
    await logAttempt(ctx, { tool, content_id: item.id, refused: (err as Error).message });
    throw err;
  }
  return { ...item, ctx };
}

// Every send or post attempt, real or dry run, is an events row.
async function logAttempt(ctx: ToolCtx, payload: Record<string, unknown>) {
  await getSupabase()
    .from("events")
    .insert({ business_id: ctx.businessId, task_id: ctx.taskId, agent: "marketing", type: "publish_attempt", payload });
}

async function markPublished(id: string, url: string | null) {
  const publishedAt = new Date().toISOString();
  await getSupabase()
    .from("content_items")
    .update({ status: "published", published_url: url, published_at: publishedAt })
    .eq("id", id);
  return publishedAt;
}

export async function publish_social_post(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const item = await approvedItem(params, ctx, "social", "publish_social_post");
  const channel = item.channel ?? "linkedin";
  // ponytail: LinkedIn only; X and Bluesky connectors when a business asks for them.
  if (channel !== "linkedin") throw new Error(`no ${channel} connector yet, only LinkedIn`);

  // ponytail: "today" is the UTC day; use the business's time zone once the profile has one.
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const { count } = await getSupabase()
    .from("content_items")
    .select("id", { count: "exact", head: true })
    .eq("business_id", item.ctx.businessId)
    .eq("channel", channel)
    .eq("status", "published")
    .gte("published_at", dayStart.toISOString());
  if ((count ?? 0) >= MAX_POSTS_PER_CHANNEL_PER_DAY) {
    await logAttempt(item.ctx, { tool: "publish_social_post", content_id: item.id, channel, refused: "daily limit" });
    throw new Error(`already ${count} ${channel} posts today; the limit is ${MAX_POSTS_PER_CHANNEL_PER_DAY} per channel per day`);
  }

  const result = await postToLinkedIn(item.body);
  const url = result.dry_run ? null : result.url;
  const publishedAt = await markPublished(item.id, url);
  await logAttempt(item.ctx, { tool: "publish_social_post", content_id: item.id, channel, dry_run: result.dry_run, url });
  return {
    status: "ok",
    summary: result.dry_run
      ? `Dry run: "${item.title}" marked published on ${channel}, nothing was posted (LinkedIn keys not set)`
      : `Posted "${item.title}" on ${channel}: ${url}`,
    data: { content_id: item.id, channel, published_at: publishedAt, published_url: url, ...result },
  };
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function send_newsletter(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const item = await approvedItem(params, ctx, "newsletter", "send_newsletter");
  const supabase = getSupabase();
  const businessId = item.ctx.businessId;

  const { data: business } = await supabase.from("businesses").select("name, profile").eq("id", businessId).single();
  const parsed = parseProfile(business?.profile);
  const address = parsed.ok ? parsed.profile.postal_address : undefined;
  if (!address) throw new Error("no postal address in the company profile; add it on the Company page before sending");
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (!secret) throw new Error("UNSUBSCRIBE_SECRET is not set, so no unsubscribe links can be made");
  if (emailLive() && !process.env.APP_URL) throw new Error("APP_URL is not set, so unsubscribe links would not work");
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  const [{ data: subs }, { data: suppressed }] = await Promise.all([
    supabase.from("email_subscribers").select("email, name, consented_at").eq("business_id", businessId),
    supabase.from("email_suppressions").select("email").eq("business_id", businessId),
  ]);
  const recipients = newsletterRecipients(subs ?? [], suppressed ?? []);
  if (!recipients.length) throw new Error("no subscribers with consent who are not unsubscribed");

  const emails = recipients.map((r) => {
    const unsubscribeUrl = `${appUrl}/api/unsubscribe?token=${signUnsubscribe(businessId, r.email, secret)}`;
    const footer = `You get this because you subscribed to ${business?.name ?? "us"}.`;
    return {
      to: r.email,
      subject: item.title,
      unsubscribeUrl,
      text: `${item.body}\n\n--\n${footer}\nUnsubscribe: ${unsubscribeUrl}\n${address}`,
      html:
        `<div style="white-space:pre-wrap">${escapeHtml(item.body)}</div>` +
        `<hr><p style="font-size:12px;color:#666">${escapeHtml(footer)} ` +
        `<a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a><br>${escapeHtml(address)}</p>`,
    };
  });

  const result = await sendNewsletterEmails(emails, `newsletter-${item.id}`);
  const count = result.dry_run ? result.would_send.count : result.sent;
  const publishedAt = await markPublished(item.id, null);
  await logAttempt(item.ctx, {
    tool: "send_newsletter",
    content_id: item.id,
    dry_run: result.dry_run,
    recipients: count,
    skipped: (subs?.length ?? 0) - recipients.length,
  });
  return {
    status: "ok",
    summary: result.dry_run
      ? `Dry run: "${item.title}" would go to ${count} subscriber${count === 1 ? "" : "s"}, nothing was sent (email keys not set)`
      : `Sent "${item.title}" to ${count} subscriber${count === 1 ? "" : "s"}`,
    data: {
      content_id: item.id,
      published_at: publishedAt,
      dry_run: result.dry_run,
      recipients: count,
      skipped: (subs?.length ?? 0) - recipients.length,
    },
  };
}

export async function reply_in_community(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult> {
  const item = await approvedItem(params, ctx, "community_reply", "reply_in_community");
  const thread = item.channel ?? "general";
  const result = await postCommunityReply(thread, item.body);
  const publishedAt = await markPublished(item.id, null);
  await logAttempt(item.ctx, { tool: "reply_in_community", content_id: item.id, thread, dry_run: result.dry_run });
  return {
    status: "ok",
    summary: `Dry run: reply to "${item.title}" marked published in ${thread}, nothing was posted (no community connected yet)`,
    data: { content_id: item.id, thread, published_at: publishedAt, ...result },
  };
}

export const marketingTools = {
  draft_social_post,
  draft_newsletter,
  draft_press_release,
  draft_community_reply,
  publish_social_post,
  send_newsletter,
  reply_in_community,
};

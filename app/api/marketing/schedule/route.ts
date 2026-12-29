import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase/server";
import { ManualPostCreateSchema, SchedulePatchSchema } from "@/lib/marketing/schemas";
import { getPrimaryBusiness } from "@/lib/marketing/workspace";
import { checkSlot } from "@/lib/marketing/schedule";
import { guarded } from "@/lib/auth/guard";

const PostFormatSchema = z.enum([
  "text",
  "image",
  "video",
  "reel",
  "carousel",
  "pdf_carousel",
  "article",
  "short",
]);

const MediaUrlSchema = z.string().trim().url();

const CreateWithMediaSchema = ManualPostCreateSchema.extend({
  post_format: PostFormatSchema.default("text"),
  media_urls: z.array(MediaUrlSchema).max(10).default([]),
  video_url: z.string().trim().url().nullable().optional(),
});

const PatchWithMediaSchema = SchedulePatchSchema.extend({
  post_format: PostFormatSchema.optional(),
  media_urls: z.array(MediaUrlSchema).max(10).optional(),
  video_url: z.string().trim().url().nullable().optional(),
});

function normalizeMediaPayload(raw: Record<string, unknown>) {
  const media_urls = Array.isArray(raw.media_urls)
    ? raw.media_urls.map((u) => (typeof u === "string" ? u.trim() : "")).filter(Boolean)
    : undefined;
  const video_url =
    typeof raw.video_url === "string" ? (raw.video_url.trim() ? raw.video_url.trim() : null) : raw.video_url;
  return { ...raw, ...(media_urls !== undefined ? { media_urls } : {}), video_url };
}

async function handlePost(request: Request) {
  const raw = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = CreateWithMediaSchema.safeParse(normalizeMediaPayload(raw));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid post" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const slot = await checkSlot(business.id, parsed.data.channel, parsed.data.scheduled_for);
  if ("error" in slot) return NextResponse.json({ error: slot.error }, { status: 409 });

  const { data, error } = await getSupabase()
    .from("content_items")
    .insert({
      business_id: business.id,
      department: "marketing",
      title: parsed.data.title,
      kind: parsed.data.kind,
      channel: parsed.data.channel,
      body: parsed.data.body,
      post_format: parsed.data.post_format,
      media_urls: parsed.data.media_urls,
      video_url: parsed.data.video_url ?? null,
      // A draft like any other: it meets the publish gate and the founder's approval when it is due.
      status: "draft",
      scheduled_for: slot.at,
      idempotency_key: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}

async function handlePatch(request: Request) {
  const raw = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = PatchWithMediaSchema.safeParse(normalizeMediaPayload(raw));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "invalid schedule" }, { status: 400 });
  }

  const business = await getPrimaryBusiness();
  if (!business) return NextResponse.json({ error: "no business seeded" }, { status: 400 });

  const supabase = getSupabase();
  const { data: existing } = await supabase
    .from("content_items")
    .select("id, status, channel")
    .eq("id", parsed.data.id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "content item not found" }, { status: 404 });
  if (existing.status === "published") return NextResponse.json({ error: "cannot reschedule already-published item" }, { status: 400 });

  const slot = await checkSlot(business.id, parsed.data.channel ?? existing.channel ?? "linkedin", parsed.data.scheduled_for, existing.id);
  if ("error" in slot) return NextResponse.json({ error: slot.error }, { status: 409 });

  const update: Record<string, unknown> = { scheduled_for: slot.at };
  if (parsed.data.channel) update.channel = parsed.data.channel;
  if (parsed.data.post_format) update.post_format = parsed.data.post_format;
  if (parsed.data.media_urls !== undefined) update.media_urls = parsed.data.media_urls;
  if (parsed.data.video_url !== undefined) update.video_url = parsed.data.video_url;

  const { data, error } = await supabase
    .from("content_items")
    .update(update)
    .eq("id", parsed.data.id)
    .eq("business_id", business.id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ item: data });
}

export const POST = guarded(handlePost);
export const PATCH = guarded(handlePatch);

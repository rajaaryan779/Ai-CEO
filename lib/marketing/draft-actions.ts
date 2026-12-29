// What the founder does to a saved draft by hand: change its words, pick another
// opening line, and record how the post did. Nothing here publishes.
import { getSupabase } from "@/lib/supabase/server";
import { parseLocal } from "@/lib/marketing/calendar";
import { loadOpenings, recordEdit, recordResult } from "@/lib/marketing/draft-history";
import { swapOpening } from "@/lib/marketing/openings";
import { loadCalendar } from "@/lib/marketing/schedule";
import { checkDraftText } from "@/lib/tools/creative";

export type ActionResult = { ok: true; problems: string[] } | { ok: false; status: number; error: string };
const refuse = (status: number, error: string): ActionResult => ({ ok: false, status, error });

// Articles are HTML with their own SEO fields, so they are not edited as plain text.
const EDITABLE_KINDS = new Set(["social", "newsletter", "press", "community_reply"]);
const EDITABLE_STATUSES = new Set(["draft", "approved", "blocked", "rejected"]);

// An approval someone has not answered yet must not have its text or state changed under it.
async function awaitingAnswer(contentId: string) {
  const supabase = getSupabase();
  const { data: chosen, error } = await supabase.from("events").select("task_id").eq("type", "tool_chosen").eq("payload->params->>content_id", contentId);
  if (error) throw new Error(`could not check for a pending approval: ${error.message}`);
  const ids = (chosen ?? []).map((c) => c.task_id).filter(Boolean);
  if (!ids.length) return false;
  const { data: open } = await supabase.from("tasks").select("id").in("id", ids).in("status", ["needs_approval", "running"]);
  return Boolean(open?.length);
}

async function draftFor(businessId: string, id: string) {
  const { data } = await getSupabase()
    .from("content_items").select("id, kind, channel, title, body, status, published_at")
    .eq("id", id).eq("business_id", businessId).maybeSingle();
  return data;
}

export async function editDraft(businessId: string, id: string, change: { body?: string; opening?: string }): Promise<ActionResult> {
  const item = await draftFor(businessId, id);
  if (!item) return refuse(404, "draft not found");
  if (!EDITABLE_KINDS.has(item.kind)) return refuse(400, `a ${item.kind} can't be edited here`);
  if (!EDITABLE_STATUSES.has(item.status) || (await awaitingAnswer(id))) {
    return refuse(409, item.status === "published" ? "it is already published" : "answer the waiting approval first");
  }

  let body = change.body?.trim() ?? "";
  if (change.opening !== undefined) {
    const openings = (await loadOpenings(businessId)).get(id) ?? [];
    if (!openings.includes(change.opening)) return refuse(400, "that opening line was not offered for this draft");
    body = swapOpening(item.body, openings, change.opening);
  }
  if (!body) return refuse(400, "the text is empty");
  if (body === item.body) return { ok: true, problems: [] };

  const problems = await checkDraftText(businessId, item.kind === "social" ? body : `${item.title}\n${body}`, item.channel ?? undefined);
  const { data: saved, error } = await getSupabase()
    .from("content_items")
    .update({
      body,
      // New words need a new approval, and any expert's sign-off was for the old ones.
      status: "draft",
      reviewed_by: null,
      gate: problems.length ? { tool: "founder_edit", passed: false, decision: "needs_edit", reasons: problems } : null,
    })
    .eq("id", id).eq("business_id", businessId).eq("status", item.status)
    .select("id");
  if (error) return refuse(500, error.message);
  if (!saved?.length) return refuse(409, "it changed while you were editing; reload and try again");
  await recordEdit(businessId, { content_id: id, channel: item.channel, before: item.body, after: body });
  return { ok: true, problems };
}

export async function saveResult(
  businessId: string,
  id: string,
  result: { posted_at?: string; views?: number | null; interactions: number },
): Promise<ActionResult> {
  const item = await draftFor(businessId, id);
  if (!item) return refuse(404, "draft not found");
  if (!["draft", "approved", "published"].includes(item.status) || (item.status !== "published" && (await awaitingAnswer(id)))) {
    return refuse(409, "results can't be recorded while it is waiting, blocked or rejected");
  }

  let postedAt: Date;
  try {
    if (result.posted_at) postedAt = parseLocal(result.posted_at, (await loadCalendar(businessId)).timeZone);
    else if (item.published_at) postedAt = new Date(item.published_at);
    else return refuse(400, "say when it was posted");
  } catch (err) {
    return refuse(400, (err as Error).message);
  }
  if (postedAt.getTime() > Date.now()) return refuse(400, "that time is in the future");

  // A post that went out by hand is published, so the timer never asks to post it again.
  if (item.status !== "published") {
    const { data: saved, error } = await getSupabase()
      .from("content_items").update({ status: "published", published_at: postedAt.toISOString() })
      .eq("id", id).eq("business_id", businessId).eq("status", item.status).select("id");
    if (error) return refuse(500, error.message);
    if (!saved?.length) return refuse(409, "it changed while being saved; reload and try again");
  }
  await recordResult(businessId, {
    content_id: id, channel: item.channel ?? "linkedin", posted_at: postedAt.toISOString(),
    views: result.views ?? null, interactions: result.interactions,
  });
  return { ok: true, problems: [] };
}

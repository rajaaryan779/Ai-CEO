// What happened to a draft after it was written: its other opening lines, the
// founder's edits, and how the post did. All kept as rows in `events`, so none
// of this needs a new table.
import { getSupabase } from "@/lib/supabase/server";
import type { Edit } from "@/lib/marketing/openings";
import type { PostResult } from "@/lib/marketing/best-times";

async function record(businessId: string, type: string, payload: Record<string, unknown>) {
  const { error } = await getSupabase().from("events").insert({ business_id: businessId, agent: "marketing", type, payload });
  if (error) throw new Error(`could not save it: ${error.message}`);
}

async function recent(businessId: string, type: string, limit: number) {
  const { data } = await getSupabase()
    .from("events")
    .select("payload, created_at")
    .eq("business_id", businessId)
    .eq("type", type)
    .order("created_at", { ascending: false })
    .limit(limit);
  // Oldest first, so a later row about the same draft wins.
  return (data ?? []).map((r) => r.payload as Record<string, unknown>).reverse();
}

// Missing openings only cost the founder a choice, so a failed save is not an error.
export async function saveOpenings(businessId: string, contentId: string, openings: string[]) {
  if (openings.length < 2) return;
  await record(businessId, "draft_openings", { content_id: contentId, openings }).catch((err) => console.warn((err as Error).message));
}

export async function loadOpenings(businessId: string): Promise<Map<string, string[]>> {
  const rows = await recent(businessId, "draft_openings", 200);
  return new Map(rows.map((p) => [String(p.content_id), Array.isArray(p.openings) ? p.openings.map(String) : []]));
}

export const recordEdit = (businessId: string, edit: Edit) =>
  record(businessId, "draft_edited", { ...edit, before: edit.before.slice(0, 4000), after: edit.after.slice(0, 4000) });

export async function pastEdits(businessId: string) {
  return (await recent(businessId, "draft_edited", 30)) as unknown as Edit[];
}

export const recordResult = (businessId: string, result: PostResult) => record(businessId, "post_result", result);

export async function loadResults(businessId: string) {
  return (await recent(businessId, "post_result", 500)) as unknown as PostResult[];
}

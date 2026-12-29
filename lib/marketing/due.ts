import { getSupabase } from "@/lib/supabase/server";
import { actOnChoice, deptWithMcp } from "@/lib/agents/department";
import { loadCalendar } from "@/lib/marketing/schedule";
import { splitSlides } from "@/lib/marketing/creative";
import { triedAtPlannedTime, type Attempt } from "@/lib/marketing/due-rules";

const PUBLISH_TOOL: Record<string, string> = { social: "publish_social_post", article: "publish_article", newsletter: "send_newsletter" };

// Takes every post whose time has come through the publish gate and leaves it
// waiting for the founder. It always asks, whatever the rules say: a clock
// alone never publishes anything.
// ponytail: runs when someone presses the button; call it from a cron job once the app is hosted.
export async function queueDuePosts(businessId: string) {
  const supabase = getSupabase();
  const { items } = await loadCalendar(businessId);
  const due = items.filter((i) => ["draft", "approved"].includes(i.status) && i.scheduled_for && Date.parse(i.scheduled_for) <= Date.now());
  const waiting: { task_id: string; title: string }[] = [];
  const skipped: { title: string; reason: string }[] = [];
  if (!due.length) return { waiting, skipped };

  const { data: goal } = await supabase
    .from("objectives").select("id").eq("business_id", businessId).eq("status", "active")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { dept, mcp } = await deptWithMcp("marketing", businessId);

  for (const item of due) {
    const skip = (reason: string) => skipped.push({ title: item.title, reason });
    const tool = PUBLISH_TOOL[item.kind];
    if (!tool) { skip(`a ${item.kind} is sent by hand`); continue; }
    if (item.kind === "social" && item.channel !== "linkedin") { skip(`no ${item.channel} connector yet, post it by hand`); continue; }
    if (splitSlides(item.body).slides.length) { skip("carousels are posted by hand: save the slide images from the Drafts page"); continue; }
    if (item.gate?.passed === false) { skip(`needs an edit first (${(item.gate.reasons ?? []).join("; ")})`); continue; }
    const { data: attempts, error: attemptsError } = await supabase
      .from("events").select("created_at, payload").eq("business_id", businessId).eq("type", "publish_attempt")
      .eq("payload->>content_id", item.id);
    if (attemptsError) { skip(`could not check earlier sends: ${attemptsError.message}`); continue; }
    if (triedAtPlannedTime((attempts ?? []) as Attempt[], item.scheduled_for!)) {
      skip("already tried at its planned time (a practice run): connect the account, then give it a new time");
      continue;
    }

    const { data: from } = item.task_id
      ? await supabase.from("tasks").select("objective_id").eq("id", item.task_id).maybeSingle()
      : { data: null };
    const objectiveId = from?.objective_id ?? goal?.id;
    if (!objectiveId) { skip("there is no active goal to attach it to"); continue; }

    // Claim it first, so two clicks can't queue the same post twice.
    const { data: claimed } = await supabase
      .from("content_items").update({ status: "in_review" }).eq("id", item.id).eq("status", item.status).select("id");
    if (!claimed?.length) { skip("already being handled"); continue; }

    const { data: task, error } = await supabase
      .from("tasks")
      .insert({
        objective_id: objectiveId, agent: "marketing", bot_id: "publisher", status: "running",
        description: `Publish the scheduled ${item.kind} "${item.title}" on ${item.channel} [bot:publisher]`,
      })
      .select("id, objective_id, agent, description, predicted_effect, bot_id, priority")
      .single();
    if (error || !task) {
      await supabase.from("content_items").update({ status: item.status }).eq("id", item.id);
      skip(`could not create the approval: ${error?.message}`);
      continue;
    }
    try {
      const action = { tool, params: { content_id: item.id }, reasoning: "Its scheduled time has come" };
      const res = await actOnChoice(task, businessId, dept, mcp, action, [tool]);
      if (res.status === "needs_approval") {
        await supabase.from("content_items").update({ status: "in_review" }).eq("id", item.id);
        waiting.push({ task_id: task.id, title: item.title });
      } else {
        skip("reason" in res.result ? res.result.reason : res.status);
      }
    } catch (err) {
      const reason = (err as Error).message;
      await supabase.from("tasks").update({ status: "failed", result: { ok: false, reason } }).eq("id", task.id);
      await supabase.from("content_items").update({ status: item.status }).eq("id", item.id);
      skip(reason);
    }
  }
  return { waiting, skipped };
}

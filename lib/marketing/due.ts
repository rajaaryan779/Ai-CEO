import { createHash } from "node:crypto";
import { getSupabase } from "@/lib/supabase/server";
import { actOnChoice, botScopeFor, deptWithMcp } from "@/lib/agents/department";
import { loadCalendar } from "@/lib/marketing/schedule";
import { splitSlides } from "@/lib/marketing/creative";
import { triedAtPlannedTime, type Attempt } from "@/lib/marketing/due-rules";

const PUBLISH_TOOL: Record<string, string> = { social: "publish_social_post", article: "publish_article", newsletter: "send_newsletter" };

// The timer leaves older posts alone: after a long gap, a person should decide.
const TIMER_LOOKBACK_MS = 3 * 864e5;
const TIMER_MAX_PER_RUN = 10;

// One booking of one text. A new time or an edit makes it a new one.
const bookingKey = (item: { scheduled_for: string | null; body: string }) =>
  `${new Date(item.scheduled_for!).toISOString()}|${createHash("sha256").update(item.body).digest("hex").slice(0, 16)}`;

// Takes every post whose time has come through the publish gate and leaves it
// waiting for the founder. It always asks, whatever the rules say: a clock
// alone never publishes anything. `auto` is the timer (lib/jobs/sweep.ts),
// which asks only once for each booking, so a practice run, a failed publish or
// an unanswered approval is not sent again every few minutes.
export async function queueDuePosts(businessId: string, { auto = false }: { auto?: boolean } = {}) {
  const supabase = getSupabase();
  const waiting: { task_id: string; title: string }[] = [];
  const skipped: { title: string; reason: string }[] = [];
  if (auto) {
    const bots = await Promise.all([botScopeFor(businessId, "scheduler"), botScopeFor(businessId, "publisher")]);
    if (bots.some((b) => b && !b.enabled)) return { waiting, skipped };
  }

  const { items } = await loadCalendar(businessId);
  const now = Date.now();
  let due = items.filter((i) => ["draft", "approved"].includes(i.status) && i.scheduled_for && Date.parse(i.scheduled_for) <= now);
  due = due.filter((item) => {
    const skip = (reason: string) => (skipped.push({ title: item.title, reason }), false);
    if (!PUBLISH_TOOL[item.kind]) return skip(`a ${item.kind} is sent by hand`);
    if (item.kind === "social" && item.channel !== "linkedin") return skip(`no ${item.channel} connector yet, post it by hand`);
    if (splitSlides(item.body).slides.length) return skip("carousels are posted by hand: save the slide images from the Drafts page");
    if (item.gate?.passed === false) return skip(`needs an edit first (${(item.gate.reasons ?? []).join("; ")})`);
    return true;
  });

  if (auto && due.length) {
    due = due.filter((i) => now - Date.parse(i.scheduled_for!) <= TIMER_LOOKBACK_MS);
    const { data: marks, error } = await supabase
      .from("events").select("payload").eq("business_id", businessId).eq("type", "due_queued")
      .in("payload->>content_id", due.map((i) => i.id));
    // Without the record of what was already asked, asking again is the risk.
    if (error) throw new Error(`could not read what was already queued: ${error.message}`);
    const asked = new Set((marks ?? []).map((m) => `${m.payload.content_id}|${m.payload.key}`));
    due = due.filter((i) => !asked.has(`${i.id}|${bookingKey(i)}`)).slice(0, TIMER_MAX_PER_RUN);
  }
  if (!due.length) return { waiting, skipped };

  const { data: goal } = await supabase
    .from("objectives").select("id").eq("business_id", businessId).eq("status", "active")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { dept, mcp } = await deptWithMcp("marketing", businessId);

  for (const item of due) {
    const skip = (reason: string) => skipped.push({ title: item.title, reason });
    const tool = PUBLISH_TOOL[item.kind];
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
    // Written before anything is asked: without it the timer could ask forever.
    const { error: markError } = await supabase.from("events").insert({
      business_id: businessId, task_id: task.id, agent: "marketing", type: "due_queued",
      payload: { content_id: item.id, key: bookingKey(item), by: auto ? "timer" : "button" },
    });
    if (markError) {
      await supabase.from("tasks").update({ status: "failed", result: { ok: false, reason: markError.message } }).eq("id", task.id);
      await supabase.from("content_items").update({ status: item.status }).eq("id", item.id);
      skip(`could not create the approval: ${markError.message}`);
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

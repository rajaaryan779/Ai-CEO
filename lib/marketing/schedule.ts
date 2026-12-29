// Reads and writes the content calendar. The rules (time zone, daily caps, free
// slots, tracking links) are in calendar.ts; scheduling never publishes.
import { getSupabase } from "@/lib/supabase/server";
import { DEFAULT_CHANNEL_CAPS } from "@/lib/marketing/bots";
import { bookedOn, capFor, isTimeZone, localDay, nextFreeSlot, parseLocal, tagLinks, utmFor, type Booked } from "@/lib/marketing/calendar";
import { hoursFrom, timingFor } from "@/lib/marketing/best-times";
import { loadResults } from "@/lib/marketing/draft-history";

export type CalendarItem = {
  id: string; kind: string; channel: string; title: string; body: string; status: string;
  scheduled_for: string | null; published_at: string | null; gate: { passed?: boolean; reasons?: string[] } | null; task_id: string | null;
};

export async function loadCalendar(businessId: string) {
  const supabase = getSupabase();
  const [{ data: settings }, { data: rows, error }, { data: business }] = await Promise.all([
    supabase.from("marketing_department_settings").select("timezone, channel_caps").eq("business_id", businessId).maybeSingle(),
    supabase
      .from("content_items")
      .select("id, kind, channel, title, body, status, scheduled_for, published_at, gate, task_id")
      .eq("business_id", businessId)
      .not("status", "in", "(rejected,blocked)")
      .order("created_at", { ascending: true }),
    supabase.from("businesses").select("profile").eq("id", businessId).single(),
  ]);
  if (error) throw new Error(`could not read the content calendar: ${error.message}`);
  const items = (rows ?? []).map((r) => ({ ...r, channel: r.channel ?? "linkedin" })) as CalendarItem[];
  const timeZone = isTimeZone(settings?.timezone ?? "") ? (settings!.timezone as string) : "UTC";
  const caps = (settings?.channel_caps as Record<string, number> | null) ?? DEFAULT_CHANNEL_CAPS;
  const website = (business?.profile as { website?: unknown } | null)?.website;
  return { items, timeZone, caps, website: typeof website === "string" ? website : null };
}

// The hours each capped channel books at, and whether they come from results.
export async function postingTimes(businessId: string) {
  const [{ caps, timeZone }, results] = await Promise.all([loadCalendar(businessId), loadResults(businessId)]);
  return { timeZone, channels: Object.keys(caps).filter((c) => caps[c] > 0).map((c) => timingFor(c, results, timeZone)) };
}

// What already takes up a slot: planned posts, and ones already out.
export function bookedFrom(items: CalendarItem[], exceptId?: string): Booked[] {
  return items.flatMap((i) => {
    const at = i.status === "published" ? i.published_at : i.scheduled_for;
    return at && i.id !== exceptId ? [{ channel: i.channel, at: new Date(at) }] : [];
  });
}

// Checks a time a person picked. Returns the UTC time, or why it can't be used.
export async function checkSlot(businessId: string, channel: string, value: string, exceptId?: string): Promise<{ at: string } | { error: string }> {
  const { items, timeZone, caps } = await loadCalendar(businessId);
  let at: Date;
  try {
    at = parseLocal(value, timeZone);
  } catch (err) {
    return { error: (err as Error).message };
  }
  if (at.getTime() < Date.now()) return { error: `that time has already passed in ${timeZone}` };
  const booked = bookedFrom(items, exceptId);
  const cap = capFor(caps, channel);
  if (bookedOn(booked, channel, localDay(at, timeZone), timeZone) >= cap) {
    const hours = hoursFrom(await loadResults(businessId), timeZone, [channel]);
    const next = nextFreeSlot({ channel, caps, booked, after: at, timeZone, hours });
    return { error: `${channel} is at its limit of ${cap} a day${next ? `; the next free slot is ${formatSlot(next, timeZone)}` : ""}` };
  }
  return { at: at.toISOString() };
}

export const formatSlot = (at: Date, timeZone: string) =>
  at.toLocaleString("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const SCHEDULABLE = new Set(["social", "article", "newsletter"]);

export async function scheduleDrafts(businessId: string, opts: { contentIds?: string[]; startDate?: string; campaign?: string; max?: number } = {}) {
  const { items, timeZone, caps, website } = await loadCalendar(businessId);
  const now = new Date();
  const start = opts.startDate ? parseLocal(opts.startDate, timeZone) : now;
  const after = start > now ? start : now;
  const booked = bookedFrom(items);
  const hours = hoursFrom(await loadResults(businessId), timeZone, [...new Set(items.map((i) => i.channel))]);

  let todo = items.filter((i) => SCHEDULABLE.has(i.kind) && ["draft", "approved"].includes(i.status) && !i.scheduled_for);
  if (opts.contentIds?.length) {
    todo = [...new Set(opts.contentIds)].map((id) => {
      const item = items.find((i) => i.id === id);
      if (!item) throw new Error(`no saved draft with id ${id}`);
      if (!todo.includes(item)) {
        throw new Error(item.scheduled_for ? `"${item.title}" is already scheduled` : `a ${item.status} ${item.kind} can't be scheduled`);
      }
      return item;
    });
  }

  const scheduled: { content_id: string; title: string; channel: string; at: string; local: string }[] = [];
  const skipped: { title: string; reason: string }[] = [];
  for (const item of todo.slice(0, opts.max ?? 10)) {
    if (item.gate?.passed === false) {
      skipped.push({ title: item.title, reason: `needs an edit first (${(item.gate.reasons ?? []).join("; ")})` });
      continue;
    }
    const slot = nextFreeSlot({ channel: item.channel, caps, booked, after, timeZone, hours });
    if (!slot) {
      skipped.push({ title: item.title, reason: `no free ${item.channel} slot in the next 60 days` });
      continue;
    }
    const utm = item.kind === "article" ? null : utmFor(item.channel, opts.campaign ?? "", item.id);
    // An approved text stays exactly as it was approved; only a draft gets its links tagged.
    const body = utm && website && item.status === "draft" ? tagLinks(item.body, website, utm) : item.body;
    const { data, error } = await getSupabase()
      .from("content_items")
      .update({ scheduled_for: slot.toISOString(), utm_params: utm, ...(body !== item.body ? { body } : {}) })
      .eq("id", item.id)
      .eq("business_id", businessId)
      .eq("status", item.status)
      .is("scheduled_for", null)
      .select("id");
    if (error) throw new Error(`could not schedule "${item.title}": ${error.message}`);
    if (!data?.length) {
      skipped.push({ title: item.title, reason: "it changed while being scheduled" });
      continue;
    }
    booked.push({ channel: item.channel, at: slot });
    scheduled.push({ content_id: item.id, title: item.title, channel: item.channel, at: slot.toISOString(), local: formatSlot(slot, timeZone) });
  }
  return { scheduled, skipped, timeZone };
}

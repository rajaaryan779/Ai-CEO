// Pure calendar rules for the Planner & Scheduler Bot (no network, no
// database), checked by calendar.check.mjs. Days and hours are always in the
// business's time zone; stored times are UTC.

const HOUR = 3_600_000;

function parts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, second: p.second };
}

export function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const localDay = (date: Date, timeZone: string) => parts(date, timeZone).day;

// The value a datetime-local input needs, in the business's time zone.
export function toLocalInput(iso: string, timeZone: string) {
  const p = parts(new Date(iso), timeZone);
  return `${p.day}T${p.time}`;
}

// "2026-12-28T10:00" as typed by the founder means that time in the business's
// time zone, wherever the server runs. A value with Z or an offset is taken as is.
export function parseLocal(value: string, timeZone: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?)?$/.exec(value.trim());
  const wanted = m ? Date.parse(`${m[1]}T${m[2] ?? "00:00"}:00Z`) : Date.parse(value);
  if (!Number.isFinite(wanted)) throw new Error(`"${value}" is not a date`);
  if (!m) return new Date(wanted);
  let utc = wanted;
  // Twice, so a guess on the wrong side of a clock change is corrected.
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(utc), timeZone);
    utc += wanted - Date.parse(`${p.day}T${p.time}:${p.second}Z`);
  }
  return new Date(utc);
}

// Content channels and the settings' cap names differ (wordpress is "blog").
export function capKey(channel: string) {
  const c = channel.toLowerCase();
  if (c === "wordpress" || c === "blogspot") return "blog";
  if (c === "email") return "newsletter";
  return c;
}

export const capFor = (caps: Record<string, number>, channel: string) => caps[capKey(channel)] ?? 1;

export const localHour = (date: Date, timeZone: string) => Number(parts(date, timeZone).time.slice(0, 2));

// Starting points for a B2B audience, not measured data. best-times.ts replaces
// them with the company's own hours once enough results are recorded.
export const PRESET_HOURS: Record<string, number[]> = {
  linkedin: [10, 15],
  x: [9, 17],
  instagram: [12, 18],
  facebook: [13, 18],
  blog: [9, 14],
  newsletter: [10, 15],
};

export type Booked = { channel: string; at: Date };

export function bookedOn(booked: Booked[], channel: string, day: string, timeZone: string) {
  return booked.filter((b) => capKey(b.channel) === capKey(channel) && localDay(b.at, timeZone) === day).length;
}

// The first weekday slot after `after` that keeps the channel under its daily cap.
export function nextFreeSlot(opts: {
  channel: string; caps: Record<string, number>; booked: Booked[]; after: Date; timeZone: string; days?: number;
  hours?: Record<string, number[]>;
}): Date | null {
  const { channel, caps, booked, after, timeZone, days = 60, hours = PRESET_HOURS } = opts;
  const cap = capFor(caps, channel);
  if (cap <= 0) return null;
  const first = Date.parse(`${localDay(after, timeZone)}T00:00:00Z`);
  for (let i = 0; i < days; i++) {
    const d = new Date(first + i * 24 * HOUR);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const day = d.toISOString().slice(0, 10);
    if (bookedOn(booked, channel, day, timeZone) >= cap) continue;
    for (const hour of hours[capKey(channel)] ?? PRESET_HOURS[capKey(channel)] ?? [11]) {
      const slot = parseLocal(`${day}T${String(hour).padStart(2, "0")}:00`, timeZone);
      // Two posts on one channel within the hour compete with each other.
      const clash = booked.some((b) => capKey(b.channel) === capKey(channel) && Math.abs(b.at.getTime() - slot.getTime()) < HOUR);
      if (slot > after && !clash) return slot;
    }
  }
  return null;
}

export type Utm = { utm_source: string; utm_medium: string; utm_campaign: string; utm_content: string };

// GA4 groups traffic by these exact medium names.
export function utmFor(channel: string, campaign: string, contentId: string): Utm {
  const key = capKey(channel);
  return {
    utm_source: key,
    utm_medium: key === "newsletter" ? "email" : "social",
    utm_campaign: campaign.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "always-on",
    utm_content: contentId.slice(0, 8),
  };
}

// Adds the tracking tags to links to the company's own site; other links and
// already tagged ones are left alone.
export function tagLinks(body: string, site: string, utm: Utm) {
  const own = new URL(site).hostname.replace(/^www\./, "");
  return body.replace(/https?:\/\/[^\s<>"')\]]+/g, (raw) => {
    const url = raw.replace(/[.,;:!?]+$/, "");
    try {
      const u = new URL(url);
      if (u.hostname.replace(/^www\./, "") !== own || u.searchParams.has("utm_source")) return raw;
      for (const [k, v] of Object.entries(utm)) u.searchParams.set(k, v);
      return u.toString() + raw.slice(url.length);
    } catch {
      return raw;
    }
  });
}

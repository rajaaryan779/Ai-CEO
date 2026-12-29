// Pure rules for choosing posting hours from the founder's own results (no
// network, no database), checked by best-times.check.mjs. With too little to
// go on, the preset hours stay.
import { capKey, localHour, PRESET_HOURS } from "./calendar.ts";

export type PostResult = { content_id: string; channel: string; posted_at: string; views?: number | null; interactions: number };

// Fewer posts than these and a difference between hours is mostly luck.
export const MIN_POSTS = 8;
export const MIN_PER_HOUR = 3;

export type Timing = { channel: string; hours: number[]; source: "results" | "preset"; posts: number; note: string };

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function timingFor(channel: string, results: PostResult[], timeZone: string): Timing {
  const key = capKey(channel);
  // One result per post: the last one entered.
  const posts = [...new Map(results.filter((r) => capKey(r.channel) === key).map((r) => [r.content_id, r])).values()]
    .filter((r) => Number.isFinite(Date.parse(r.posted_at)) && Number.isFinite(r.interactions));
  const preset = PRESET_HOURS[key] ?? [11];
  const fallback = (why: string): Timing => ({ channel: key, hours: preset, source: "preset", posts: posts.length, note: why });
  if (posts.length < MIN_POSTS) return fallback(`${posts.length} of ${MIN_POSTS} posts with results, using preset hours`);

  // A rate is fairer than a count, but only when every post has its views.
  const rate = posts.every((p) => (p.views ?? 0) > 0);
  const byHour = new Map<number, number[]>();
  for (const p of posts) {
    const hour = localHour(new Date(p.posted_at), timeZone);
    byHour.set(hour, [...(byHour.get(hour) ?? []), rate ? p.interactions / p.views! : p.interactions]);
  }
  const ranked = [...byHour].filter(([, v]) => v.length >= MIN_PER_HOUR).map(([hour, v]) => ({ hour, score: median(v) })).sort((a, b) => b.score - a.score);
  if (ranked.length < 2) return fallback(`${posts.length} posts, but not ${MIN_PER_HOUR} each at two different hours to compare, using preset hours`);
  return {
    channel: key,
    hours: ranked.slice(0, 2).map((r) => r.hour),
    source: "results",
    posts: posts.length,
    note: `from ${posts.length} posts, ranked by typical ${rate ? "interactions per view" : "interactions"}`,
  };
}

export const hoursFrom = (results: PostResult[], timeZone: string, channels: string[]) =>
  Object.fromEntries(channels.map((c) => [capKey(c), timingFor(c, results, timeZone).hours]));

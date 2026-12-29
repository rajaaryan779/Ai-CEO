// Run: node lib/marketing/best-times.check.mjs
import assert from "node:assert/strict";
import { timingFor } from "./best-times.ts";
import { nextFreeSlot, PRESET_HOURS } from "./calendar.ts";

const zone = "Asia/Kolkata";
// hour is local; India is UTC+5:30.
const post = (id, hour, interactions, views, channel = "linkedin") => ({
  content_id: id, channel, interactions, views,
  posted_at: new Date(Date.parse(`2026-12-01T${String(hour).padStart(2, "0")}:00:00+05:30`)).toISOString(),
});

assert.deepEqual(timingFor("linkedin", [], zone).hours, PRESET_HOURS.linkedin);
assert.match(timingFor("linkedin", [], zone).note, /0 of 8 posts/);

const seven = Array.from({ length: 7 }, (_, i) => post(`${i}`, i % 2 ? 9 : 18, 5, 100));
assert.equal(timingFor("linkedin", seven, zone).source, "preset");
// Eight posts all at one hour give nothing to compare.
assert.equal(timingFor("linkedin", Array.from({ length: 8 }, (_, i) => post(`${i}`, 9, 5, 100)), zone).source, "preset");
// The same post recorded again is still one post.
assert.equal(timingFor("linkedin", [...seven, post("0", 9, 9, 100)], zone).posts, 7);
// Other channels do not count.
assert.equal(timingFor("x", seven, zone).posts, 0);

const mixed = [
  ...["a", "b", "c"].map((id) => post(id, 9, 2, 100)),
  ...["d", "e", "f"].map((id) => post(id, 18, 9, 100)),
  ...["g", "h", "i"].map((id) => post(id, 13, 5, 100)),
  // One lucky post is not enough to pick an hour.
  post("j", 7, 90, 100),
];
const best = timingFor("linkedin", mixed, zone);
assert.equal(best.source, "results");
assert.deepEqual(best.hours, [18, 13]);
assert.match(best.note, /10 posts.*per view/);
// Without views for every post, counts are compared instead.
assert.match(timingFor("linkedin", [...mixed, post("k", 9, 1, null)], zone).note, /typical interactions$/);

const slot = nextFreeSlot({ channel: "linkedin", caps: { linkedin: 1 }, booked: [], after: new Date("2026-12-07T00:00:00Z"), timeZone: zone, hours: { linkedin: best.hours } });
assert.equal(slot.toISOString(), "2026-12-07T12:30:00.000Z"); // Monday 18:00 in India

console.log("best-times checks passed");

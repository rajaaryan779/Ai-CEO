// Run: node lib/marketing/calendar.check.mjs
import assert from "node:assert/strict";
import { bookedOn, nextFreeSlot, parseLocal, tagLinks, toLocalInput, utmFor } from "./calendar.ts";

const IN = "Asia/Kolkata";
const NY = "America/New_York";
assert.equal(parseLocal("2026-12-28T10:00", IN).toISOString(), "2026-12-28T04:30:00.000Z");
assert.equal(parseLocal("2026-12-28", IN).toISOString(), "2026-12-27T18:30:00.000Z");
assert.equal(parseLocal("2026-12-28T10:00:00Z", IN).toISOString(), "2026-12-28T10:00:00.000Z");
assert.equal(parseLocal("2026-03-08T12:00", NY).toISOString(), "2026-03-08T16:00:00.000Z"); // day the clocks change
assert.equal(toLocalInput("2026-12-28T04:30:00.000Z", IN), "2026-12-28T10:00"); // round trip
assert.throws(() => parseLocal("soon", IN), /not a date/);

const caps = { linkedin: 2, blog: 1, x: 0 };
const friday = parseLocal("2026-12-25T11:00", IN);
const slot = (channel, booked = [], after = friday) => nextFreeSlot({ channel, caps, booked, after, timeZone: IN })?.toISOString() ?? null;
const at = (s) => parseLocal(s, IN);
assert.equal(slot("linkedin"), at("2026-12-25T15:00").toISOString()); // 10:00 has passed
assert.equal(slot("linkedin", [{ channel: "linkedin", at: at("2026-12-25T15:00") }]), at("2026-12-28T10:00").toISOString()); // skips the weekend
// Two already booked at odd times fills the day even though 15:00 looks free.
const full = [{ channel: "linkedin", at: at("2026-12-25T12:00") }, { channel: "linkedin", at: at("2026-12-25T18:00") }];
assert.equal(slot("linkedin", full), at("2026-12-28T10:00").toISOString());
assert.equal(slot("wordpress", [{ channel: "blogspot", at: at("2026-12-25T09:00") }]), at("2026-12-28T09:00").toISOString()); // both count as blog
assert.equal(slot("x"), null); // cap 0 turns a channel off
// 23:30 in India is the previous UTC day; it still counts on the Indian day.
assert.equal(bookedOn([{ channel: "linkedin", at: at("2026-12-25T00:30") }], "linkedin", "2026-12-25", IN), 1);

const utm = utmFor("linkedin", "Launch: Citations!", "abcdef12-3456");
assert.deepEqual(utm, { utm_source: "linkedin", utm_medium: "social", utm_campaign: "launch-citations", utm_content: "abcdef12" });
const tagged = tagLinks("See https://www.acme.com/a?b=1. Or https://other.com/x", "https://acme.com", utm);
assert.match(tagged, /acme\.com\/a\?b=1&utm_source=linkedin&.*utm_content=abcdef12\. Or https:\/\/other\.com\/x$/);
assert.equal(tagLinks(tagged, "https://acme.com", utm), tagged);

console.log("calendar checks passed");

import assert from "node:assert/strict";
import { MAX_HANDOFF_HOPS, handoffHop, pickHandoffTarget, replanAllowed, worthHandingOff } from "./handoff.ts";

assert.equal(handoffHop("Research competitors"), 0);
assert.equal(handoffHop(null), 0);
assert.equal(handoffHop("[handoff:1] Intelligence Bot found: ..."), 1);
assert.equal(handoffHop("[bot:seo] [handoff:2] ..."), 2);
// only the leading marker counts
assert.equal(handoffHop("Use web_search ... [handoff:5]"), 0);

const workable = new Set(["intel", "seo", "creative", "publisher"]);
const none = new Set();

// first workable target wins
assert.equal(pickHandoffTarget(["seo", "creative"], workable, none, 0), "seo");
// a disabled target is skipped
assert.equal(pickHandoffTarget(["seo", "creative"], workable, new Set(["seo"]), 0), "creative");
// a bot with no tools (scheduler/analytics) is skipped
assert.equal(pickHandoffTarget(["scheduler", "publisher"], workable, none, 1), "publisher");
assert.equal(pickHandoffTarget(["scheduler"], workable, none, 0), null);
// unknown bots are skipped
assert.equal(pickHandoffTarget(["nope"], workable, none, 0), null);
// chain cap
assert.equal(pickHandoffTarget(["seo"], workable, none, MAX_HANDOFF_HOPS - 1), "seo");
assert.equal(pickHandoffTarget(["seo"], workable, none, MAX_HANDOFF_HOPS), null);
assert.equal(pickHandoffTarget([], workable, none, 0), null);

assert.equal(replanAllowed(0), true);
assert.equal(replanAllowed(1), true);
assert.equal(replanAllowed(2), false);

// a re-check that found no change has nothing to hand on
assert.equal(worthHandingOff({ changed: false }), false);
assert.equal(worthHandingOff({ changed: true }), true);
assert.equal(worthHandingOff({ results: [] }), true);
assert.equal(worthHandingOff(null), true);
// tool results carry a top-level `changed` (monitor_competitors {}, track_competitor_pricing,
// detect_site_changes, monitor_news_and_mentions): nothing new means no handoff
assert.equal(worthHandingOff({ changed: false, competitors: [{ changed: false }] }), false);
assert.equal(worthHandingOff({ changed: true, competitors: [{ changed: true }, { changed: false }] }), true);
assert.equal(worthHandingOff({ changed: false, plans: [], note: "no pricing page found" }), false);
assert.equal(worthHandingOff({ changed: false, sites: [{ added: 0, removed: 0, updated: 0 }] }), false);
assert.equal(worthHandingOff({ changed: false, total: 12, new_since_last: [] }), false);

console.log("handoff checks passed!");

assert.equal(worthHandingOff({ handoff: false }), false);

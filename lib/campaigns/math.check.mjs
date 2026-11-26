// Run: node lib/campaigns/math.check.mjs
import assert from "node:assert/strict";
import { belowFloor, midpoint, progressPct } from "./math.ts";

// MRR 10,000 -> target 12,000; ended at 11,500 = 75% of the gap.
assert.equal(progressPct(10000, 11500, 12000), 75);
// Churn 3.0 -> target 2.0 (lower is better); ended at 2.5 = 50%.
assert.equal(progressPct(3, 2.5, 2), 50);
// Went the wrong way.
assert.equal(progressPct(100, 90, 120), -50);
assert.equal(progressPct(null, 5, 10), null);
assert.equal(progressPct(5, 5, 5), 100);

assert.equal(belowFloor(10500, 10800, 10000, 12000), true);
assert.equal(belowFloor(11000, 10800, 10000, 12000), false);
// Lower is better: churn 2.9 against a floor of 2.7 is off track.
assert.equal(belowFloor(2.9, 2.7, 3, 2), true);
assert.equal(belowFloor(2.6, 2.7, 3, 2), false);

assert.equal(midpoint(new Date("2026-11-01T00:00:00Z"), new Date("2026-11-11T00:00:00Z")).toISOString(), "2026-11-06T00:00:00.000Z");

console.log("campaign math ok");

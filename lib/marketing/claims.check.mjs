// Run: node lib/marketing/claims.check.mjs
import assert from "node:assert/strict";
import { validateClaims } from "./claims.ts";

const now = new Date("2026-12-07T00:00:00Z");

const approved = [
  {
    id: "c1",
    claim_text: "Launch a revenue-ready app in 60 days or we keep working for free",
    metric_value: "60 days",
    status: "active",
    expires_at: "2027-06-01T00:00:00Z",
  },
  {
    id: "c2",
    claim_text: "Ready-made clone scripts start from $950",
    metric_value: "$950",
    status: "active",
    expires_at: null,
  },
  {
    id: "c3",
    claim_text: "Legacy 2024 promo offered 40% off",
    metric_value: "40%",
    status: "active",
    expires_at: "2025-01-01T00:00:00Z",
  },
];

// 1. Grounded claims pass.
const ok = validateClaims("Launch your app in 60 days starting at $950 with full source code.", approved, now);
assert.equal(ok.ok, true);
assert.deepEqual(ok.ungrounded, []);
assert.deepEqual(ok.expired, []);

// 2. Ungrounded quantitative claim fails.
const bad = validateClaims("Guaranteed 300% ROI in 60 days for every founder!", approved, now);
assert.equal(bad.ok, false);
assert.deepEqual(bad.ungrounded, ["300%"]);

// 3. Expired claim fails.
const exp = validateClaims("Get 40% off your build today.", approved, now);
assert.equal(exp.ok, false);
assert.deepEqual(exp.expired, ["40%"]);

// 4. Plain prose without numeric/guarantee assertions passes even with empty library.
const prose = validateClaims("OyeLabs helps founders ship mobile and web products faster.", [], now);
assert.equal(prose.ok, true);

console.log("claims checks passed");

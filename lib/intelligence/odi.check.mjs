// Run: node lib/intelligence/odi.check.mjs
import assert from "node:assert/strict";
import { odiScore, rankMarketGaps } from "./odi.ts";
import { contentSha256, hasContentChanged } from "./competitors.ts";

// Ulwick ODI Opportunity Score: importance + max(importance - satisfaction, 0)
assert.equal(odiScore(9, 3), 15);
assert.equal(odiScore(10, 2), 18);
// Regret clamps at 0 when satisfaction >= importance.
assert.equal(odiScore(5, 8), 5);
assert.equal(odiScore(7, 7), 7);
// Out-of-range inputs clamp to [1, 10].
assert.equal(odiScore(12, 0), 19);

const ranked = rankMarketGaps([
  { job_statement: "Low gap", segment: "SMB", importance: 5, satisfaction: 5 },
  { job_statement: "High gap", segment: "Founders", importance: 9, satisfaction: 2 },
]);
assert.equal(ranked[0].job_statement, "High gap");
assert.equal(ranked[0].opportunity_score, 16);

// Competitor SHA-256 diffing
const h1 = contentSha256("  Pricing: $950  ");
const h2 = contentSha256("Pricing: $950");
assert.equal(h1, h2);
assert.equal(hasContentChanged(h1, "Pricing: $950").changed, false);
assert.equal(hasContentChanged(h1, "Pricing: $1,250").changed, true);

console.log("odi and competitor checks passed");

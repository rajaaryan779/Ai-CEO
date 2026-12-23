// Run: node lib/marketing/bots.check.mjs
import assert from "node:assert/strict";
import { MARKETING_BOTS, botForTool, deriveBotStatus } from "./bots.ts";

assert.equal(MARKETING_BOTS.length, 6);
assert.equal(botForTool("draft_seo_article"), "seo");
assert.equal(botForTool("publish_article"), "publisher");
assert.equal(botForTool("synthesize_market_gaps"), "intel");
assert.equal(botForTool("draft_social_post"), "creative");
assert.equal(botForTool("draft_carousel"), "creative");
assert.equal(botForTool("schedule_content"), "scheduler"); // with no tools every scheduler task failed

const seo = MARKETING_BOTS.find((b) => b.id === "seo");
assert.ok(seo);
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article for uber clone" }], true), "working");
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article" }], false), "paused");
assert.equal(deriveBotStatus(seo, [{ status: "needs_approval", description: "seo refresh" }], true), "awaiting");
assert.equal(deriveBotStatus(seo, [], true), "idle");

console.log("marketing bots checks passed");

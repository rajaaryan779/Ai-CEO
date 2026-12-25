// Run: node lib/marketing/bots.check.mjs
import assert from "node:assert/strict";
import { MARKETING_BOTS, botForTool, botsForCeo, deriveBotStatus } from "./bots.ts";

assert.equal(MARKETING_BOTS.length, 6);
assert.equal(botForTool("draft_seo_article"), "seo");
assert.equal(botForTool("publish_article"), "publisher");
assert.equal(botForTool("check_wordpress_posts"), "publisher");
assert.equal(botForTool("synthesize_market_gaps"), "intel");
assert.equal(botForTool("draft_social_post"), "creative");
assert.equal(botForTool("report_meta_ads"), "analytics");

// The CEO is offered the ads bot only when a real account is set up, so it can't plan tasks that must fail.
const live = { META_AD_ACCOUNT_ID: "1", META_ADS_ACCESS_TOKEN: "t" };
assert.deepEqual(botsForCeo({}).map((b) => b.id), ["intel", "seo", "creative", "publisher"]);
assert.deepEqual(botsForCeo({ META_ADS_SAMPLE_DATA: "1" }).map((b) => b.id), ["intel", "seo", "creative", "publisher"]);
assert.ok(botsForCeo(live).some((b) => b.id === "analytics"));

const seo = MARKETING_BOTS.find((b) => b.id === "seo");
assert.ok(seo);
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article for uber clone" }], true), "working");
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article" }], false), "paused");
assert.equal(deriveBotStatus(seo, [{ status: "needs_approval", description: "seo refresh" }], true), "awaiting");
assert.equal(deriveBotStatus(seo, [], true), "idle");

console.log("marketing bots checks passed");

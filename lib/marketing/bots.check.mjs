// Run: node lib/marketing/bots.check.mjs
import assert from "node:assert/strict";
import { MARKETING_BOTS, botForTool, botsForCeo, deriveBotStatus } from "./bots.ts";

assert.equal(MARKETING_BOTS.length, 6);
assert.equal(botForTool("draft_seo_article"), "seo");
assert.equal(botForTool("publish_article"), "publisher");
assert.equal(botForTool("check_sent_articles"), "publisher");
assert.equal(botForTool("synthesize_market_gaps"), "intel");
assert.equal(botForTool("draft_social_post"), "creative");
assert.equal(botForTool("report_meta_ads"), "analytics");

// The CEO is offered the ads bot only when a real account is set up, so it can't plan tasks that must fail.
const live = { META_AD_ACCOUNT_ID: "1", META_ADS_ACCESS_TOKEN: "t" };
assert.deepEqual(botsForCeo({}).map((b) => b.id), ["intel", "seo", "creative", "scheduler", "publisher"]);
assert.deepEqual(botsForCeo({ META_ADS_SAMPLE_DATA: "1" }).map((b) => b.id), ["intel", "seo", "creative", "scheduler", "publisher"]);
assert.ok(botsForCeo(live).some((b) => b.id === "analytics"));
assert.equal(botForTool("draft_carousel"), "creative");
assert.equal(botForTool("schedule_content"), "scheduler"); // with no tools every scheduler task failed

const seo = MARKETING_BOTS.find((b) => b.id === "seo");
assert.ok(seo);
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article for uber clone" }], true), "working");
assert.equal(deriveBotStatus(seo, [{ status: "running", description: "Run draft_seo_article" }], false), "paused");
assert.equal(deriveBotStatus(seo, [{ status: "needs_approval", description: "seo refresh" }], true), "awaiting");
assert.equal(deriveBotStatus(seo, [], true), "idle");

console.log("marketing bots checks passed");

// Every tool of the two research bots can be run from its page, and forms build the right parameters.
{
  const { TOOL_FORMS, formParams } = await import("./tool-forms.ts");
  for (const id of ["intel", "seo"]) {
    const bot = MARKETING_BOTS.find((b) => b.id === id);
    for (const t of bot.defaultTools) assert.ok(TOOL_FORMS[t], `no form for ${t}`);
  }
  const known = new Set(MARKETING_BOTS.flatMap((b) => b.defaultTools));
  for (const t of Object.keys(TOOL_FORMS)) assert.ok(known.has(t), `form for unknown tool ${t}`);
  assert.deepEqual(formParams(TOOL_FORMS.map_keywords, { seed: " taxi app ", keywords: "a\n\n b ", domain: "" }), { ok: true, params: { seed: "taxi app", keywords: ["a", "b"] } });
  assert.equal(formParams(TOOL_FORMS.create_content_brief, {}).ok, false);
  assert.deepEqual(formParams(TOOL_FORMS.analyze_competitors, { competitors: "a.com" }).params, { competitors: [{ url: "https://a.com" }] });
  assert.deepEqual(formParams(TOOL_FORMS.define_kpi_tree, { nodes: "Leads | leads | north_star | 40" }).params.nodes, [{ name: "Leads", metric: "leads", driver_type: "north_star", target_value: 40 }]);
  console.log("tool form checks passed");
}

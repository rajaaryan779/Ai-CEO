// Run: node lib/policy/rules.check.mjs
import assert from "node:assert/strict";
import { evaluateRules, matchesScope } from "./rules.ts";

const seed = [
  { rule: "spend over $50 needs approval", scope: "tool:*", action: "require_approval", limits: { max_amount_usd: 50 } },
  { rule: "never delete data", scope: "tool:*.delete", action: "deny", limits: {} },
];
const act = (agent, tool, params = {}) => ({ agent, tool, params });

assert.equal(evaluateRules(seed, act("sales", "offer_discount", { amount_usd: 40 })).decision, "allow");
assert.deepEqual(evaluateRules(seed, act("sales", "offer_discount", { amount_usd: 120 })), {
  decision: "require_approval",
  reason: "spend over $50 needs approval",
});
assert.equal(evaluateRules(seed, act("marketing", "draft_newsletter", { audience_size: 900 })).decision, "allow");
assert.equal(evaluateRules([], act("ops", "delete_records")).decision, "deny");

const custom = [
  ...seed,
  { rule: "Marketing must always ask me", scope: "agent:marketing", action: "require_approval", limits: {} },
  { rule: "never discount over $200", scope: "tool:offer_discount", action: "deny", limits: { max_amount_usd: 200 } },
];
assert.equal(evaluateRules(custom, act("marketing", "draft_press_release")).reason, "Marketing must always ask me");
assert.equal(evaluateRules(custom, act("sales", "score_lead")).decision, "allow");
// block beats ask: $250 is over both the $50 approval rule and the $200 block
assert.deepEqual(evaluateRules(custom, act("sales", "offer_discount", { amount_usd: 250 })), {
  decision: "deny",
  reason: "never discount over $200",
});
assert.equal(evaluateRules(custom, act("sales", "offer_discount", { amount_usd: 150 })).decision, "require_approval");

// Publish gate: public tools are held, banned phrases block, private tools pass.
const gate = [
  ...seed,
  { rule: "public content needs approval", scope: "public", action: "require_approval", limits: {} },
  {
    rule: "never say banned phrases",
    scope: "public",
    action: "deny",
    limits: { banned_phrases: ["revolutionary", "best in class", "guaranteed"] },
  },
];
const publish = (text) => ({ ...act("marketing", "publish_social_post", { content_id: "x" }), public: true, text });
assert.deepEqual(evaluateRules(gate, publish("Results GUARANTEED or your money back.")), {
  decision: "deny",
  reason: "never say banned phrases (found: guaranteed)",
});
assert.equal(evaluateRules(gate, publish("We are best  in class.")).reason, "never say banned phrases (found: best in class)");
assert.deepEqual(evaluateRules(gate, publish("A calm note about our new export feature.")), {
  decision: "require_approval",
  reason: "public content needs approval",
});
// With no rules at all, publishing still waits for the founder; a private tool does not.
assert.equal(evaluateRules([], publish("Hello.")).decision, "require_approval");
assert.equal(evaluateRules([{ rule: "posts may go out", scope: "tool:publish_social_post", action: "allow", limits: {} }], publish("Hello.")).decision, "allow");
assert.equal(evaluateRules([], act("marketing", "draft_social_post")).decision, "allow");
// whole words only: "guaranteedly" and "unrevolutionary" are not the banned words
assert.equal(evaluateRules(gate, publish("guaranteedly unrevolutionary")).decision, "require_approval");
assert.equal(evaluateRules(gate, act("marketing", "draft_social_post", { topic: "guaranteed wins" })).decision, "allow");
assert.equal(matchesScope("public", "marketing", "publish_social_post", true), true);
assert.equal(matchesScope("public", "marketing", "draft_social_post"), false);

// MCP tools: approval holds, blocked denies, allowed still meets every rule.
const mcp = (permission, params = {}, extra = {}) => ({ ...act("marketing", "mcp__wp__create_post", params), mcp: { permission }, ...extra });
assert.deepEqual(evaluateRules(seed, mcp("approval")), { decision: "require_approval", reason: "MCP tool needs your approval" });
assert.deepEqual(evaluateRules(seed, mcp("blocked")), { decision: "deny", reason: "MCP tool is blocked" });
assert.equal(evaluateRules([], mcp("blocked")).decision, "deny");
assert.equal(evaluateRules(seed, mcp("allowed")).decision, "allow");
assert.equal(evaluateRules(seed, mcp("allowed", { amount_usd: 120 })).decision, "require_approval");
assert.equal(evaluateRules(custom.concat({ rule: "no wp", scope: "tool:mcp__wp__create_post", action: "deny" }), mcp("allowed")).decision, "deny");
// a deny rule beats the MCP approval hold
assert.equal(evaluateRules(custom.concat({ rule: "no marketing", scope: "agent:marketing", action: "deny" }), mcp("approval")).reason, "no marketing");
// deleting is never allowed, even when the founder allowed the tool
assert.equal(evaluateRules([], { ...act("marketing", "mcp__wp__delete_post"), mcp: { permission: "allowed" } }).decision, "deny");
// a "can publish" server's allowed tool goes through the publish gate
assert.equal(evaluateRules(gate, mcp("allowed", {}, { public: true, text: "hello" })).reason, "public content needs approval");
assert.equal(evaluateRules(gate, mcp("allowed", {}, { public: true, text: "GUARANTEED wins" })).decision, "deny");

assert.equal(matchesScope("*", "x", "y"), true);
assert.equal(matchesScope("agent:sales", "sales", "score_lead"), true);
assert.equal(matchesScope("agent:sales", "marketing", "score_lead"), false);
assert.equal(matchesScope("tool:score_lead", "sales", "score_lead"), true);
assert.equal(matchesScope("bogus", "sales", "score_lead"), false);

console.log("rules checks passed");

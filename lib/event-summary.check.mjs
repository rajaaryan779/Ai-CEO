import assert from "node:assert/strict";
import { eventSummary } from "./event-summary.ts";

assert.equal(eventSummary(null), "");
assert.equal(eventSummary({ tool: "web_search", summary: "Found 3 pages" }), "web_search · Found 3 pages");
assert.equal(eventSummary({ decision: "allow", reason: "low risk" }), "allow · low risk");
assert.equal(eventSummary({ cost_usd: 0.01234, purpose: "choose_action", bot_id: "intel" }), "$0.0123 · choose_action");
assert.equal(eventSummary({ a: 1, b: "x", c: { d: 1 }, e: true, f: 2 }), "a: 1 · b: x · e: true");
assert.ok(eventSummary({ summary: "x".repeat(500) }).length <= 160);
assert.equal(eventSummary({ documents: ["A", "B"] }), "documents: A, B");
console.log("event-summary ok");

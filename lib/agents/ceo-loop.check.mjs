import assert from "node:assert/strict";
import { deliverableText, MAX_CEO_ROUNDS, REVIEW_LOCK_MS, decideReview, departmentLoads, reviewLockHolder, taskResultText } from "./ceo-loop.ts";

const base = { verdict: "continue", measurable: true, targetReached: false, doneCount: 1, nextTaskCount: 1, priorRounds: 0 };
const out = (o) => decideReview({ ...base, ...o }).outcome;

assert.equal(out({}), "continue");
// a reached KPI closes the goal whatever the model says
assert.equal(out({ targetReached: true, verdict: "ask_founder" }), "met");
// the model can't declare a KPI goal met
assert.equal(out({ verdict: "complete" }), "ask_founder");
// a goal without a KPI closes on the model's word, but only if something got done
assert.equal(out({ verdict: "complete", measurable: false }), "met");
assert.equal(out({ verdict: "complete", measurable: false, doneCount: 0 }), "ask_founder");
assert.equal(out({ nextTaskCount: 0 }), "ask_founder");
// the loop stops by itself, and only the founder can extend it
assert.equal(out({ priorRounds: MAX_CEO_ROUNDS }), "ask_founder");
assert.equal(out({ priorRounds: MAX_CEO_ROUNDS, byFounder: true }), "continue");

const T = Date.parse("2026-12-23T10:00:00Z");
const ev = (id, type, s) => ({ id, type, created_at: new Date(T + s * 1000).toISOString() });
assert.equal(reviewLockHolder([ev("b", "ceo_review_started", 1), ev("a", "ceo_review_started", 0)], T + 2000), "a");
assert.equal(reviewLockHolder([ev("a", "ceo_review_started", 0), ev("r", "ceo_review", 5), ev("b", "ceo_review_started", 6)], T + 7000), "b");
assert.equal(reviewLockHolder([ev("a", "ceo_review_started", 0), ev("f", "ceo_review_failed", 5)], T + 7000), null);
assert.equal(reviewLockHolder([ev("a", "ceo_review_started", 0)], T + REVIEW_LOCK_MS + 1), null);

assert.equal(taskResultText({ ok: false, reason: "no  login" }), "no login");
assert.equal(taskResultText(null), "");

const loads = departmentLoads([
  { agent: "sales", status: "done" },
  { agent: "marketing", status: "failed", result: { reason: "latest" } },
  { agent: "marketing", status: "failed", result: { reason: "older" } },
  { agent: "sales", status: "needs_approval" },
]);
assert.deepEqual(loads.map((l) => [l.agent, l.done, l.failed, l.awaiting, l.reason]), [["marketing", 0, 2, 0, "latest"], ["sales", 1, 0, 1, null]]);
assert.equal(deliverableText({ report: "# Top fixes", score: 9 }), "# Top fixes");
assert.equal(deliverableText({ score: 9 }), '{"score":9}');
assert.equal(deliverableText(null), "");
assert.ok(deliverableText({ report: "x".repeat(50) }, 10).startsWith("xxxxxxxxxx\n[cut"));

console.log("ceo-loop checks passed");

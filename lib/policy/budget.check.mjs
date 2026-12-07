// Run: node lib/policy/budget.check.mjs
import assert from "node:assert/strict";
import { evaluateBudgetPolicy, evaluateHierarchySpend, windowBounds } from "./budget-math.ts";

const now = new Date("2026-12-07T10:30:00Z");

// 1. Window bounds for daily, monthly, and lifetime credit caps
const daily = windowBounds("daily", now);
assert.equal(daily.start.toISOString(), "2026-12-07T00:00:00.000Z");
const monthly = windowBounds("calendar_month_utc", now);
assert.equal(monthly.start.toISOString(), "2026-12-01T00:00:00.000Z");
const life = windowBounds("lifetime", now);
assert.equal(life.start.toISOString(), "1970-01-01T00:00:00.000Z");

// 2. Exact $5 (500 cents) credit policy evaluation (80% warning, 100% hard stop)
const ceoCredit = {
  scope_type: "agent",
  scope_id: "ceo",
  window_kind: "lifetime",
  amount_cents: 500,
  warn_percent: 80,
  hard_stop_enabled: true,
  is_active: true,
};
assert.equal(evaluateBudgetPolicy(ceoCredit, 250).status, "ok");
assert.equal(evaluateBudgetPolicy(ceoCredit, 250).blocked, false);

const warn = evaluateBudgetPolicy(ceoCredit, 420);
assert.equal(warn.status, "warning");
assert.equal(warn.blocked, false);

const stop = evaluateBudgetPolicy(ceoCredit, 500);
assert.equal(stop.status, "hard_stop");
assert.equal(stop.blocked, true);
assert.ok(stop.reason?.includes("$5.00"));

// 3. Hierarchy check across company -> department -> agent/bot
const policies = [
  { scope_type: "company", scope_id: "*", window_kind: "calendar_month_utc", amount_cents: 5000, warn_percent: 80, hard_stop_enabled: true, is_active: true },
  { scope_type: "department", scope_id: "marketing", window_kind: "daily", amount_cents: 1000, warn_percent: 80, hard_stop_enabled: true, is_active: true },
  { scope_type: "agent", scope_id: "marketing:seo", window_kind: "lifetime", amount_cents: 500, warn_percent: 80, hard_stop_enabled: true, is_active: true },
];

const blockedBot = evaluateHierarchySpend(policies, {
  "company:*:calendar_month_utc": 1200,
  "department:marketing:daily": 400,
  "agent:marketing:seo:lifetime": 500,
});
assert.equal(blockedBot.blocked, true);
assert.ok(blockedBot.reason?.includes("marketing:seo"));

const okBot = evaluateHierarchySpend(policies, {
  "company:*:calendar_month_utc": 1200,
  "department:marketing:daily": 400,
  "agent:marketing:seo:lifetime": 350,
});
assert.equal(okBot.blocked, false);

console.log("budget credit cap checks passed");

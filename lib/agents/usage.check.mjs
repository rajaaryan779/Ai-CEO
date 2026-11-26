// Run: node lib/agents/usage.check.mjs
import assert from "node:assert/strict";
import { formatTokens, usageByAgent } from "./usage.ts";

const at = (h) => new Date(Date.UTC(2026, 10, 25, h)).toISOString();
const events = [
  { agent: "sales", created_at: at(9), payload: { cost_usd: 0.2, model: "claude-sonnet-5", input_tokens: 10, output_tokens: 300, cache_write_tokens: 60000, cache_read_tokens: 0, total_tokens: 60310 } },
  { agent: "sales", created_at: at(10), payload: { cost_usd: 0.05, model: "claude-sonnet-5", input_tokens: 5, output_tokens: 100, cache_write_tokens: 0, cache_read_tokens: 60000, total_tokens: 60105 } },
  { agent: "ceo", created_at: at(8), payload: { cost_usd: 0.4, model: "claude-opus-5-5", input_tokens: 20, output_tokens: 900, cache_write_tokens: 70000, cache_read_tokens: 0, total_tokens: 70920 } },
  // Logged before token tracking: cost only.
  { agent: "sales", created_at: at(1), payload: { cost_usd: 0.3 } },
];

const all = usageByAgent(events);
assert.equal(all.rows[0].agent, "sales"); // 0.55 beats 0.4
const sales = all.rows.find((r) => r.agent === "sales");
assert.equal(sales.calls, 3);
assert.equal(sales.untracked, 1);
assert.equal(sales.cost, 0.55);
assert.equal(sales.input, 15);
assert.equal(sales.output, 400);
assert.equal(sales.cacheWrite, 60000);
assert.equal(sales.cacheRead, 60000);
assert.equal(sales.total, 120415);
assert.deepEqual(sales.models, ["claude-sonnet-5"]);
assert.equal(all.totals.calls, 4);
assert.equal(all.totals.cost, 0.95);
assert.equal(all.totals.total, 191335);

// Period filter drops the 01:00 cost-only call.
const today = usageByAgent(events, new Date(Date.UTC(2026, 10, 25, 6)));
assert.equal(today.totals.calls, 3);
assert.equal(today.rows.find((r) => r.agent === "sales").untracked, 0);

assert.equal(formatTokens(950), "950");
assert.equal(formatTokens(66548), "66.5k");
assert.equal(formatTokens(1234567), "1.23M");

console.log("usage checks passed");

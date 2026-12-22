// Run: node lib/api/objective-input.check.mjs
import assert from "node:assert/strict";
import { parseObjectiveInput } from "./objective-input.ts";

const base = { text: "Grow leads", target_metric: "qualified_leads_per_week", target_value: 20 };
assert.deepEqual(parseObjectiveInput(base), { ok: true, value: base });
assert.deepEqual(parseObjectiveInput({ ...base, target_value: "15", deadline: "2027-03-31" }).value, {
  ...base,
  target_value: 15,
  deadline: "2027-03-31",
});
assert.equal(parseObjectiveInput({ ...base, deadline: "" }).ok, true);

for (const bad of [null, "x", [1]]) assert.equal(parseObjectiveInput(bad).error, "body must be a JSON object");
assert.match(parseObjectiveInput({ text: "x" }).error, /required/);
assert.match(parseObjectiveInput({ ...base, text: 5 }).error, /required/);
assert.equal(parseObjectiveInput({ ...base, target_value: "abc" }).error, "target_value must be a number");
assert.equal(parseObjectiveInput({ ...base, target_value: {} }).error, "target_value must be a number");
assert.equal(parseObjectiveInput({ ...base, target_value: "" }).error, "target_value must be a number");
assert.match(parseObjectiveInput({ ...base, deadline: "notadate" }).error, /deadline must be a date/);
assert.match(parseObjectiveInput({ ...base, deadline: 5 }).error, /deadline must be a date/);

console.log("objective-input checks passed");

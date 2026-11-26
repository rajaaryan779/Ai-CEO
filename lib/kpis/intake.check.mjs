// Run: node lib/kpis/intake.check.mjs
import assert from "node:assert/strict";
import { validatePoints } from "./intake.ts";
import { parseKpiCsv } from "./csv.ts";

const ok = validatePoints({ metric: " MRR ", value: "1200.5", date: "2026-11-20" });
assert.equal(ok.ok, true);
assert.deepEqual(ok.points, [{ metric: "mrr", value: 1200.5, ts: "2026-11-20T00:00:00.000Z" }]);

assert.match(validatePoints([{ metric: "mrr", value: "abc" }]).error, /row 1: value must be a number/);
assert.match(validatePoints([{ metric: "mrr", value: 1 }, { metric: "mrr", value: "" }]).error, /row 2: value/);
assert.match(validatePoints({ metric: "mrr", value: "1e400" }).error, /value must be a number/);
assert.match(validatePoints({ metric: "Bad Name!", value: 1 }).error, /metric must be a short name/);
assert.match(validatePoints({ value: 1 }).error, /metric is required/);
assert.match(validatePoints({ metric: "mrr", value: 1, ts: "2999-01-01" }).error, /future/);
assert.match(validatePoints({ metric: "mrr", value: 1, ts: "not a date" }).error, /date must look like/);
assert.match(validatePoints([]).error, /at least one/);
assert.match(validatePoints(null).error, /at least one/);
assert.match(validatePoints(Array.from({ length: 1001 }, () => ({ metric: "mrr", value: 1 }))).error, /at most 1000/);

const csv = parseKpiCsv("﻿Metric,Value,Date\r\nmrr,10500,2026-11-20\r\n\r\nnps, 41 \n");
assert.equal(csv.ok, true);
assert.deepEqual(csv.rows, [
  { metric: "mrr", value: "10500", ts: "2026-11-20" },
  { metric: "nps", value: "41" },
]);
assert.equal(validatePoints(csv.rows).ok, true);
assert.equal(parseKpiCsv("mrr,100\nnps,40").ok, false);
assert.equal(parseKpiCsv("metric,value").ok, false);

console.log("intake checks passed");

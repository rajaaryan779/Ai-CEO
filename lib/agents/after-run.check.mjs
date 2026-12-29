// Run: node lib/agents/after-run.check.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterRunEffects } from "./after-run.ts";

// Every other tool keeps its behaviour, whatever its data says.
assert.deepEqual(afterRunEffects(false, {}), { simulateKpi: true, shareResult: true });
assert.deepEqual(afterRunEffects(false, { sample: true }), { simulateKpi: true, shareResult: true });
// Reading a report never moves a KPI; only real results are shared.
assert.deepEqual(afterRunEffects(true, { sample: false }), { simulateKpi: false, shareResult: true });
assert.deepEqual(afterRunEffects(true, { sample: true }), { simulateKpi: false, shareResult: false });

// Both ways a task finishes (straight away, or after approval) go through the same step.
const src = readFileSync(new URL("./department.ts", import.meta.url), "utf8");
const count = (re) => (src.match(re) ?? []).length;
// Once in completeRun, once for a tool that threw (scoreToolFailure).
assert.equal(count(/await evaluateTask\(/g), 2);
assert.equal(count(/\? reportCompletion\(/g), 1);
assert.equal(count(/await completeRun\(/g), 2);

console.log("after-run checks passed");

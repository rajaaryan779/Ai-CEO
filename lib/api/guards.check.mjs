// Run: node lib/api/guards.check.mjs
import assert from "node:assert/strict";
import { isUuid, readJsonObject, taskGate } from "./guards.ts";

assert.equal(isUuid("3f8ae87c-1931-49f4-b624-cb879442f0de"), true);
for (const bad of ["not-a-uuid", "", null, undefined, 5, "3f8ae87c-1931-49f4-b624-cb879442f0de-x"]) assert.equal(isUuid(bad), false);

assert.deepEqual(taskGate(null, "queued"), { status: 404, error: "task not found" });
assert.deepEqual(taskGate({ status: "done" }, "queued"), { status: 409, error: "task is done, not queued" });
assert.equal(taskGate({ status: "queued" }, "queued"), null);
assert.equal(taskGate({ status: "needs_approval" }, "needs_approval"), null);

const req = (body) => new Request("http://x/", { method: "POST", body });
assert.deepEqual(await readJsonObject(req('{"a":1}')), { a: 1 });
for (const body of ["null", "[1]", '"x"', "not json", ""]) assert.deepEqual(await readJsonObject(req(body)), {});

console.log("guards checks passed");

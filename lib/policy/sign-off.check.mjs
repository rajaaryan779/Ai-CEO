// Run: node lib/policy/sign-off.check.mjs
import assert from "node:assert/strict";
import { signOffProblem } from "./sign-off.ts";

const experts = ["dr-ana"];
// Not regulated: nothing changes, signed off or not.
assert.equal(signOffProblem(false, null, []), null);
assert.equal(signOffProblem(false, "anyone", experts), null);
// Regulated: no sign-off is refused, with the exact message the tools show.
assert.equal(signOffProblem(true, null, experts), "needs an expert reviewer's sign-off");
assert.equal(signOffProblem(true, "", experts), "needs an expert reviewer's sign-off");
assert.equal(signOffProblem(true, undefined, []), "needs an expert reviewer's sign-off");
// Regulated: only a member marked expert reviewer counts.
assert.match(signOffProblem(true, "intern", experts), /expert reviewer/);
assert.equal(signOffProblem(true, "dr-ana", experts), null);

console.log("sign-off checks passed");

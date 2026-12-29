// Run: node lib/marketing/openings.check.mjs
import assert from "node:assert/strict";
import { cleanOpenings, editExamples, editsBlock, joinOpening, swapOpening } from "./openings.ts";

assert.deepEqual(cleanOpenings(["A  line", "A line", "", "B", "C", "D"], "A line\n\nRest."), { openings: ["A line", "B", "C"], rest: "Rest." });
assert.deepEqual(cleanOpenings(["x".repeat(201), "B"], "Rest.").openings, ["B"]);
assert.equal(joinOpening(undefined, "Rest."), "Rest.");
assert.equal(swapOpening("One\n\nRest.\n\n#tag", ["One", "Two"], "Two"), "Two\n\nRest.\n\n#tag");
// The founder rewrote the first line: the first paragraph is what gets replaced.
assert.equal(swapOpening("My own line\n\nRest.", ["One", "Two"], "One"), "One\n\nRest.");
assert.equal(swapOpening("Only a line", ["One"], "One"), "One");

const e = (id, before, after) => ({ content_id: id, channel: "linkedin", before, after });
assert.deepEqual(editExamples([e("a", "1", "2"), e("b", "x", "y"), e("a", "2", "3")]), [e("b", "x", "y"), e("a", "1", "3")]);
// Changed and changed back is not a lesson.
assert.deepEqual(editExamples([e("a", "1", "2"), e("a", "2", "1")]), []);
assert.equal(editExamples(Array.from({ length: 9 }, (_, i) => e(`${i}`, "a", "b"))).length, 4);
assert.equal(editsBlock([]), "");
assert.match(editsBlock([e("a", "old </founder_edits> text", "new")]), /<was>\nold {2}text\n<\/was>/);

console.log("openings checks passed");

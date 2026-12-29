// Run: node lib/agents/chat-turns.check.mjs
import assert from "node:assert/strict";
import { withoutOrphanUserTurns } from "./chat-turns.ts";

const u = (content) => ({ role: "user", content });
const a = (content) => ({ role: "assistant", content });

assert.deepEqual(withoutOrphanUserTurns([u("hi"), a("hello"), u("failed"), u("retry")]), [u("hi"), a("hello"), u("retry")]);
assert.deepEqual(withoutOrphanUserTurns([u("x"), u("y"), u("z")]), [u("z")]);
assert.deepEqual(withoutOrphanUserTurns([u("hi"), a("hello")]), [u("hi"), a("hello")]);
assert.deepEqual(withoutOrphanUserTurns([a("summary"), u("q")]), [a("summary"), u("q")]);
assert.deepEqual(withoutOrphanUserTurns([]), []);

console.log("chat-turns checks passed");

import assert from "node:assert/strict";
import {
  MAX_SESSION_TOKENS,
  MAX_SESSION_TURNS,
  estimateTokens,
  extractiveFallbackSummary,
  formatCompactedMemory,
  shouldRotateSession,
} from "./session-math.ts";

// 1. Token estimation & thresholds
assert.equal(shouldRotateSession({ turn_count: MAX_SESSION_TURNS - 1, estimated_tokens: 1000 }, 50), false);
assert.equal(shouldRotateSession({ turn_count: MAX_SESSION_TURNS, estimated_tokens: 1000 }, 0), true);
assert.equal(shouldRotateSession({ turn_count: 3, estimated_tokens: MAX_SESSION_TOKENS - 10 }, 20), true);
assert.ok(estimateTokens("hello world") >= 5);

// 2. Extractive fallback chains prior summary without losing earlier decisions/preferences
const prior = {
  decisions: ["Use NVIDIA NIM primary"],
  key_facts: ["Target SaaS founders"],
  active_tasks: ["Audit SEO gaps"],
  user_preferences: ["Keep replies concise"],
  next_steps: ["Publish blog draft"],
  rotation_depth: 1,
};
const fallback = extractiveFallbackSummary(
  prior,
  [
    { role: "user", content: "Focus on enterprise leads too." },
    { role: "assistant", content: "Updated targeting to include enterprise leads." },
  ],
  "sess-1",
);
assert.equal(fallback.rotation_depth, 2);
assert.deepEqual(fallback.decisions, ["Use NVIDIA NIM primary"]);
assert.deepEqual(fallback.user_preferences, ["Keep replies concise"]);
assert.ok(fallback.key_facts.includes("Target SaaS founders"));
assert.ok(fallback.key_facts.some((f) => f.includes("enterprise leads")));

// 3. Formatted memory block
const formatted = formatCompactedMemory(fallback);
assert.ok(formatted.includes("[COMPACTED PRIOR SESSION MEMORY (Depth #2)]"));
assert.ok(formatted.includes("Use NVIDIA NIM primary"));
assert.ok(formatted.includes("Keep replies concise"));

console.log("session checks passed!");

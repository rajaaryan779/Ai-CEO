import assert from "node:assert/strict";
import {
  asPredictedEffect,
  isMissingColumn,
  lessonsText,
  predictionScore,
  rankLessons,
  realDelta,
  templatedLesson,
  toolRunScore,
} from "./feedback.ts";

// Prediction parsing
assert.deepEqual(asPredictedEffect({ metric: "signups", expected_delta: 5 }), { metric: "signups", expected_delta: 5 });
assert.equal(asPredictedEffect(null), null);
assert.equal(asPredictedEffect({ metric: "signups" }), null);

// Scores
assert.equal(predictionScore(10, 10), 1);
assert.equal(predictionScore(10, -20), 0);
assert.ok(Math.abs(predictionScore(10, 5) - (1 - 5 / 11)) < 1e-9);
assert.equal(toolRunScore({ status: "ok", summary: "done" }), 1);
assert.equal(toolRunScore({ ok: false, reason: "boom" }), 0);
assert.equal(toolRunScore(null), 0);

// Real KPI delta over a task window
const since = "2026-12-10T00:00:00Z";
assert.equal(realDelta([{ value: 100, ts: "2026-12-09T00:00:00Z" }, { value: "112.5", ts: "2026-12-11T00:00:00Z" }], since), 12.5);
assert.equal(realDelta([{ value: 100, ts: "2026-12-11T00:00:00Z" }], since), null, "no baseline");
assert.equal(realDelta([{ value: 100, ts: "2026-12-09T00:00:00Z" }], since), null, "nothing after");

// Templated lessons: simulated ones are labelled and count half
assert.equal(templatedLesson("marketing", "x", "m", 0.5, false), null);
const real = templatedLesson("marketing", "x", "m", 0.9, false);
assert.equal(real.confidence, 0.9);
const sim = templatedLesson("marketing", "x", "m", 0.9, true);
assert.match(sim.text, /^\(simulated result, unverified\)/);
assert.equal(sim.confidence, 0.45);
assert.equal(templatedLesson("marketing", "x", "m", 0.1, true).confidence, 0.45);

// Lesson ranking: own bot first, other bots excluded, distilled before templated, max 3
const rows = [
  { text: "dept template high", confidence: 0.99, source: "template", bot_id: null },
  { text: "dept distilled", confidence: 0.6, source: "distilled", bot_id: null },
  { text: "other bot", confidence: 1, source: "distilled", bot_id: "seo" },
  { text: "intel template", confidence: 0.5, source: "template", bot_id: "intel" },
  { text: "intel distilled", confidence: 0.4, source: "distilled", bot_id: "intel" },
];
assert.deepEqual(
  rankLessons(rows, "intel").map((l) => l.text),
  ["intel distilled", "intel template", "dept distilled"],
);
assert.deepEqual(
  rankLessons(rows, null).map((l) => l.text),
  ["dept distilled", "dept template high"],
);
assert.equal(lessonsText([]), "none yet");
assert.equal(lessonsText([{ text: "a", confidence: 0.5 }]), "- a (confidence 0.5)");

// Missing-column fallback detection
assert.ok(isMissingColumn({ message: "column lessons.business_id does not exist" }, ["business_id", "bot_id"]));
assert.ok(isMissingColumn({ message: "Could not find the 'bot_id' column of 'lessons' in the schema cache" }, ["bot_id"]));
assert.ok(!isMissingColumn({ message: "permission denied" }, ["bot_id"]));
assert.ok(!isMissingColumn(null, ["bot_id"]));

console.log("evaluator.check.mjs: ok");

import assert from "node:assert/strict";
import { priorityRank, sortTasksByPriority } from "./priority.ts";

assert.equal(priorityRank("critical"), 0);
assert.equal(priorityRank("high"), 1);
assert.equal(priorityRank("medium"), 2);
assert.equal(priorityRank("low"), 3);
assert.equal(priorityRank(undefined), 2);

const sorted = sortTasksByPriority([
  { id: "low-1", priority: "low", created_at: "2026-12-10T01:00:00Z" },
  { id: "med-2", priority: "medium", created_at: "2026-12-10T02:00:00Z" },
  { id: "crit-1", priority: "critical", created_at: "2026-12-10T03:00:00Z" },
  { id: "med-1", priority: "medium", created_at: "2026-12-10T01:00:00Z" },
  { id: "high-1", priority: "high", created_at: "2026-12-10T04:00:00Z" },
]);

assert.deepEqual(
  sorted.map((t) => t.id),
  ["crit-1", "high-1", "med-1", "med-2", "low-1"],
);

console.log("priority checks passed!");

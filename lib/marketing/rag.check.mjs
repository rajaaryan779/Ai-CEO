// Run: node lib/marketing/rag.check.mjs
import assert from "node:assert/strict";
import { chunkDocument, normalizeKnowledgeScope } from "./rag.ts";

assert.equal(normalizeKnowledgeScope("department_only"), "department_only");
assert.equal(normalizeKnowledgeScope("global_only"), "global_only");
assert.equal(normalizeKnowledgeScope("invalid"), "global_and_department");

const text = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1}: OyeLabs builds scalable white-label apps in 60 days.`).join("\n\n");
const chunks = chunkDocument(text, 220, 40);
assert.ok(chunks.length >= 3, `expected >=3 chunks, got ${chunks.length}`);
assert.ok(chunks.every((c) => c.length <= 260));
assert.equal(chunkDocument("   ", 220, 40).length, 0);

console.log("rag chunking checks passed");

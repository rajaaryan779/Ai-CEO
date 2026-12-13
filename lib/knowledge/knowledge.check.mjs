// Run: node lib/knowledge/knowledge.check.mjs
import assert from "node:assert/strict";
import { chunkText } from "./chunk.ts";
import { extractText, htmlToText, sourceTypeFor } from "./extract.ts";
import {
  Lru,
  buildContext,
  groupChunks,
  mergeDescription,
  normalizeName,
  queryNgrams,
  resolveScopeKeys,
  rrfFuse,
  scopeFromParams,
  scopeKeyOf,
} from "./core.ts";
import { EMBED_DIM, embedQuery, embedTexts, toPgVector } from "./embed.ts";

// 1. Chunker: bounded size, overlap, headings start chunks, short text is one chunk.
const paras = Array.from({ length: 30 }, (_, i) => `Paragraph ${i + 1}: OyeLabs builds white-label apps and ships them in sixty days for founders.`).join("\n\n");
const chunks = chunkText(paras, 1000, 150);
assert.ok(chunks.length >= 3, `expected >=3 chunks, got ${chunks.length}`);
assert.ok(chunks.every((c) => c.length <= 1000), "chunk over max");
const firstTail = chunks[0].slice(-60).trim();
assert.ok(chunks[1].includes(firstTail.slice(-30)), "overlap missing");
assert.deepEqual(chunkText("  short text  "), ["short text"]);
assert.equal(chunkText("   ").length, 0);
const md = `# Pricing\n\n${"Starter plan details. ".repeat(30)}\n\n## Enterprise\n\n${"Enterprise plan details. ".repeat(20)}`;
const mdChunks = chunkText(md, 1000, 150);
assert.ok(mdChunks.some((c) => c.startsWith("## Enterprise")), "heading should start a chunk");
const longSentence = "word ".repeat(1000);
assert.ok(chunkText(longSentence, 500, 50).every((c) => c.length <= 500));

// 2. Extraction: md / html / json; unknown types rejected.
assert.equal(sourceTypeFor("Notes.MD"), "md");
assert.equal(sourceTypeFor("x.bin", "application/pdf"), "pdf");
assert.equal(sourceTypeFor("x.exe"), null);
const mdOut = await extractText({ buffer: Buffer.from("﻿# Title\r\n\r\nBody   text\n\n\n\nMore"), fileName: "a.md" });
assert.equal(mdOut.sourceType, "md");
assert.equal(mdOut.text, "# Title\n\nBody text\n\nMore");
const html = `<html><head><title>T</title><script>evil()</script></head><body><nav>Home About</nav>
<article><h1>Acme Pricing</h1><p>${"Acme sells rideshare clone apps to founders. ".repeat(12)}</p><h2>Plans</h2><p>Starter costs $999.</p></article></body></html>`;
const htmlText = htmlToText(html);
assert.ok(htmlText.includes("# Acme Pricing"), htmlText.slice(0, 200));
assert.ok(htmlText.includes("## Plans"));
assert.ok(!htmlText.includes("evil()"));
const htmlOut = await extractText({ buffer: Buffer.from(html), fileName: "page.html" });
assert.equal(htmlOut.sourceType, "html");
await assert.rejects(() => extractText({ buffer: Buffer.from("x"), fileName: "a.exe" }), /unsupported file type/);
await assert.rejects(() => extractText({ buffer: Buffer.from("   "), fileName: "a.txt" }), /no text/);

// 3. Name normalization + query n-grams.
assert.equal(normalizeName('  "Acme   Corp."  '), "acme corp");
assert.equal(normalizeName("Uber Clone"), normalizeName("uber  clone"));
assert.ok(queryNgrams("How does Acme Corp price?").includes("acme corp"));

// 4. Scope keys and resolution.
assert.equal(scopeKeyOf({}), "company");
assert.equal(scopeKeyOf({ department: "marketing" }), "dept:marketing");
assert.equal(scopeKeyOf({ department: "marketing", agentKey: "marketing:seo" }), "agent:marketing:seo");
assert.deepEqual(resolveScopeKeys({ agentKey: "marketing:seo" }), ["company", "dept:marketing", "agent:marketing:seo"]);
assert.deepEqual(resolveScopeKeys({ agentKey: "marketing:seo", setting: "department_only" }), ["dept:marketing", "agent:marketing:seo"]);
assert.deepEqual(resolveScopeKeys({ agentKey: "marketing", setting: "global_only" }), ["company", "agent:marketing"]);
assert.deepEqual(resolveScopeKeys({ department: "sales" }), ["company", "dept:sales"]);
assert.deepEqual(resolveScopeKeys({}), ["company"]);
assert.deepEqual(resolveScopeKeys({ agentKey: "ceo", allDepartments: ["sales", "marketing", "marketing"] }), ["company", "dept:marketing", "dept:sales", "agent:ceo"]);
assert.deepEqual(scopeFromParams("agent", null, "marketing:intel"), { department: "marketing", agentKey: "marketing:intel", scopeKey: "agent:marketing:intel" });
assert.ok("error" in scopeFromParams("department"));
assert.ok("error" in scopeFromParams("bogus"));

// 5. RRF, grouping, description merge, context assembly, LRU.
const fused = rrfFuse([[{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]]);
assert.deepEqual(fused.map((x) => x.id), ["b", "a", "c"]);
assert.ok(Math.abs(fused[0].rrf - (1 / 62 + 1 / 61)) < 1e-12);
const groups = groupChunks([{ content: "x".repeat(4000) }, { content: "y".repeat(3000) }, { content: "z".repeat(1000) }], 6000);
assert.equal(groups.length, 2);
assert.equal(mergeDescription("Acme builds apps.", "acme builds apps."), "Acme builds apps.");
assert.equal(mergeDescription("A.", "B."), "A. B.");
const ctx = buildContext(
  [
    { title: "Pricing", scope_key: "company", content: "Starter is $999." },
    { title: "Long", scope_key: "dept:marketing", content: "L".repeat(10_000) },
  ],
  [{ source: "Acme", target: "Uber clone", relation: "offers", description: "flagship" }],
  3000,
);
assert.ok(ctx.startsWith("[1] Pricing (company)\nStarter is $999."));
assert.ok(ctx.includes("[2] Long (dept:marketing)"));
assert.ok(ctx.length <= 3000, `context too long: ${ctx.length}`);
const lru = new Lru(2, 1000);
lru.set("a", 1, 0);
lru.set("b", 2, 0);
lru.get("a", 1);
lru.set("c", 3, 1);
assert.equal(lru.get("b", 1), undefined, "least recently used evicted");
assert.equal(lru.get("a", 1), 1);
assert.equal(lru.get("a", 5000), undefined, "expired");

// 6. Embedding smoke test (local model in .local-data/models).
const [doc1, doc2] = await embedTexts([
  "Our Starter plan costs $999 and includes a white-label rideshare app.",
  "The office kitchen is cleaned every Friday afternoon.",
]);
assert.equal(doc1.length, EMBED_DIM);
const q = await embedQuery("How much does the starter plan cost?");
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
assert.ok(dot(q, doc1) > dot(q, doc2), `related ${dot(q, doc1)} should beat unrelated ${dot(q, doc2)}`);
assert.ok(Math.abs(dot(doc1, doc1) - 1) < 1e-3, "embeddings are normalized");
assert.match(toPgVector([0.1, -0.2]), /^\[0\.1,-0\.2\]$/);

console.log("knowledge checks passed");

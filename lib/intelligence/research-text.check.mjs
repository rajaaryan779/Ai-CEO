// Run: node lib/intelligence/research-text.check.mjs
import assert from "node:assert/strict";
import { wantsRecency, isLoginWalled, truncateHeadTail, looksLikeBlockPage, shortDate, cacheKeyFor } from "./research-text.ts";

// Recency intent
assert.ok(wantsRecency("latest tweet by elon"));
assert.ok(wantsRecency("What is the current price of Notion's Plus plan?"));
assert.ok(wantsRecency("any news about Stripe?"));
assert.ok(!wantsRecency("explain what a feature matrix is"));

// Login walls
assert.ok(isLoginWalled("https://x.com/elonmusk"));
assert.ok(isLoginWalled("https://www.linkedin.com/company/stripe"));
assert.ok(!isLoginWalled("https://www.notion.com/pricing"));
assert.ok(!isLoginWalled("https://xx.com/a"));
assert.ok(!isLoginWalled("not a url"));

// Head/tail truncation
const short = truncateHeadTail("  a   b  c ", 100);
assert.deepEqual(short, { text: "a b c", truncated: false });
const words = Array.from({ length: 2000 }, (_, i) => `w${i}`).join(" ");
const cut = truncateHeadTail(words, 1000);
assert.equal(cut.truncated, true);
assert.ok(cut.text.length <= 1000, `length ${cut.text.length}`);
assert.ok(cut.text.startsWith("w0 w1 "));
assert.ok(cut.text.endsWith("w1999"));
assert.ok(cut.text.includes("middle of page omitted"));
const [head, tail] = cut.text.split("[…middle of page omitted…]");
assert.ok(head.length > tail.length * 2, "head keeps about 75%");
assert.ok(!/\bw\d*$/.test(head.trim()) || /w\d+$/.test(head.trim()), "cut on a word boundary");

// Fake-success pages
assert.ok(looksLikeBlockPage("Just a moment...", ""));
assert.ok(looksLikeBlockPage("X", "Something went wrong. Try reloading."));
assert.ok(!looksLikeBlockPage("Pricing | Notion", "Plus $10 per seat/month billed annually"));

// Dates and cache keys
assert.equal(shortDate("2026-12-16T10:02:00Z"), "2026-12-16");
assert.equal(shortDate("Tue, 15 Dec 2026 08:00:00 GMT"), "2026-12-15");
assert.equal(shortDate("not a date"), "");
assert.equal(shortDate(undefined), "");
assert.equal(cacheKeyFor("  Latest   Tweet ", 5), cacheKeyFor("latest tweet", 3));
assert.notEqual(cacheKeyFor("a", 5), cacheKeyFor("a", 20));

console.log("research-text checks passed");

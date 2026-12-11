import assert from "node:assert/strict";
import { dedupeSearchResults } from "./web-search.ts";
import { detectChallengePage, extractPageSummary, parseRobotsDisallow, robotsTxtAllows } from "./crawler.ts";

// 1. Search deduplication
const deduped = dedupeSearchResults([
  { title: "A", url: "https://www.example.com/blog/", snippet: "1", engine: "serper" },
  { title: "B", url: "https://example.com/blog", snippet: "2", engine: "duckduckgo" },
  { title: "C", url: "https://example.com/pricing", snippet: "3", engine: "serper" },
]);
assert.equal(deduped.length, 2);

// 2. robots.txt parsing & matching
const disallowed = parseRobotsDisallow("User-agent: *\nDisallow: /admin\nDisallow: /private/\n");
assert.equal(robotsTxtAllows("/blog/post", disallowed), true);
assert.equal(robotsTxtAllows("/admin/users", disallowed), false);

// 3. Challenge detection
assert.equal(detectChallengePage(403, "<html><title>Just a moment...</title></html>"), true);
assert.equal(detectChallengePage(200, "<html><title>Normal Site</title></html>"), false);

// 4. HTML extraction
const summary = extractPageSummary(
  "https://oyelabs.com/",
  `<html><head><title>OyeLabs AI</title><meta name="description" content="AI Growth Platform" /></head>
   <body><h1>Build Faster</h1><h2>Features</h2><p>Hello world</p>
   <a href="/pricing">Pricing</a><a href="https://other.com/out">Out</a></body></html>`,
);
assert.equal(summary.title, "OyeLabs AI");
assert.equal(summary.meta_description, "AI Growth Platform");
assert.deepEqual(summary.headings, ["Build Faster", "Features"]);
assert.deepEqual(summary.links, ["https://oyelabs.com/pricing"]);

console.log("intelligence research & crawler checks passed!");

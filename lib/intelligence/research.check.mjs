import assert from "node:assert/strict";
import { dedupeSearchResults, parseDuckDuckGoHtml, unwrapDuckDuckGoUrl, parseMojeekHtml } from "./web-search.ts";
import { detectChallengePage, parseSitemapXml, prioritizeSitemapUrls } from "./crawler.ts";
import { parseRobotsTxt, isAllowedByRobots } from "./robots.ts";
import { extractPage } from "./html-extract.ts";
import { detectTech } from "./tech-detect.ts";
import { isPublicHttpsUrl, isPublicIp } from "./url-safety.ts";

// 1. Search deduplication + keyless parsers
const deduped = dedupeSearchResults([
  { title: "A", url: "https://www.example.com/blog/", snippet: "1", engine: "serper" },
  { title: "B", url: "https://example.com/blog", snippet: "2", engine: "duckduckgo" },
  { title: "C", url: "https://example.com/pricing", snippet: "3", engine: "serper" },
]);
assert.equal(deduped.length, 2);
assert.equal(unwrapDuckDuckGoUrl("//duckduckgo.com/l/?uddg=https%3A%2F%2Facme.io%2Fx&rut=1"), "https://acme.io/x");
const ddg = parseDuckDuckGoHtml(`<div class="result results_links"><h2 class="result__title"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Facme.io%2F">Acme Apps</a></h2><a class="result__snippet">Build an Uber clone</a></div>
<div class="result result--ad"><a class="result__a" href="https://duckduckgo.com/y.js?ad=1">Ad</a></div>`);
assert.deepEqual(ddg.map((r) => [r.title, r.url, r.snippet]), [["Acme Apps", "https://acme.io/", "Build an Uber clone"]]);
const mj = parseMojeekHtml(`<ul class="results-standard"><li><h2><a href="https://b.io/">B</a></h2><p class="s">snip</p></li></ul>`);
assert.equal(mj[0].url, "https://b.io/");

// 2. robots.txt (RFC 9309 / google robotstxt semantics)
const r1 = parseRobotsTxt("User-agent: *\nDisallow: /admin\nAllow: /admin/public\nDisallow: /*.pdf$\nSitemap: https://a.io/sm.xml\n", "AiCEO-IntelligenceBot/1.1");
assert.equal(isAllowedByRobots("/blog/post", r1), true);
assert.equal(isAllowedByRobots("/admin/users", r1), false);
assert.equal(isAllowedByRobots("/admin/public/x", r1), true); // longer Allow wins
assert.equal(isAllowedByRobots("/files/a.pdf", r1), false);
assert.equal(isAllowedByRobots("/files/a.pdf?x=1", r1), true); // $ anchors the end
assert.deepEqual(r1.sitemaps, ["https://a.io/sm.xml"]);
const r2 = parseRobotsTxt("User-agent: *\nDisallow: /\n\nUser-agent: AiCEO-IntelligenceBot\nDisallow: /private\n", "AiCEO-IntelligenceBot/1.1");
assert.equal(isAllowedByRobots("/blog", r2), true); // specific group shadows *
assert.equal(isAllowedByRobots("/private/x", r2), false);
const r3 = parseRobotsTxt("User-agent: *\nAllow: /page\nDisallow: /page\n", "x");
assert.equal(isAllowedByRobots("/page", r3), true); // tie allows

// 3. Challenge detection
assert.equal(detectChallengePage(403, "<html><title>Just a moment...</title></html>"), true);
assert.equal(detectChallengePage(200, "<html><title>Normal Site</title></html>"), false);

// 4. Sitemaps: index vs urlset, prioritisation
assert.deepEqual(parseSitemapXml(`<?xml version="1.0"?><sitemapindex><sitemap><loc>https://a.io/post-sitemap.xml</loc></sitemap></sitemapindex>`).sitemaps, ["https://a.io/post-sitemap.xml"]);
const sm = parseSitemapXml(`<urlset><url><loc>https://a.io/team</loc></url><url><loc><![CDATA[https://www.a.io/pricing]]></loc></url><url><loc>https://other.com/pricing</loc></url></urlset>`);
assert.deepEqual(prioritizeSitemapUrls(sm.pages, "a.io"), ["https://www.a.io/pricing", "https://a.io/team"]);

// 5. Page extraction: SEO fields, main content, CTAs, page type, tech
const page = extractPage(
  "https://oyelabs.com/",
  `<html><head><title>OyeLabs AI</title><meta name="description" content="AI Growth Platform" />
   <meta property="og:title" content="OyeLabs OG" /><meta name="generator" content="WordPress 6.5" />
   <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"OyeLabs"},{"@type":"WebSite"}]}</script>
   <script src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"></script></head>
   <body><header><nav><a href="/pricing">Pricing</a><a href="https://other.com/out">Out</a></nav></header>
   <main><h1>Build Faster</h1><h2>Our Process</h2><p>${"We build on-demand apps for founders, with launch support, and real analytics. ".repeat(12)}</p>
   <a href="/contact">Get a Free Quote</a></main>
   <footer>Cookie settings Privacy footer junk</footer></body></html>`,
);
assert.equal(page.title, "OyeLabs AI");
assert.equal(page.meta_description, "AI Growth Platform");
assert.equal(page.og.title, "OyeLabs OG");
assert.deepEqual(page.schema_types.sort(), ["Organization", "WebSite"]);
assert.deepEqual(page.headings, ["Build Faster", "Our Process"]);
assert.equal(page.h1_count, 1);
assert.deepEqual(page.links, ["https://oyelabs.com/pricing", "https://oyelabs.com/contact"]);
assert.deepEqual(page.cta_texts, ["Get a Free Quote"]);
assert.ok(!page.main_text.includes("footer junk"));
assert.ok(page.tech.some((t) => t.name === "WordPress") && page.tech.some((t) => t.name === "Google Analytics"));
assert.equal(page.page_type, "service");

// 6. Tech detection by header
assert.ok(detectTech({ html: "", scriptSrcs: [], headers: { "CF-RAY": "abc" } }).some((t) => t.name === "Cloudflare"));

// 7. SSRF guards
for (const bad of ["http://a.io", "https://localhost/", "https://127.0.0.1/", "https://2130706433/", "https://user@a.io/", "https://a.io%2F@evil.com/", "https://metadata.google.internal/", "https://x.internal/"]) {
  assert.equal(isPublicHttpsUrl(bad), false, bad);
}
assert.equal(isPublicHttpsUrl("https://oyelabs.com/pricing"), true);
assert.equal(isPublicIp("10.0.0.1"), false);
assert.equal(isPublicIp("100.100.100.200"), false);
assert.equal(isPublicIp("::ffff:127.0.0.1"), false);
assert.equal(isPublicIp("93.184.216.34"), true);

console.log("intelligence research & crawler checks passed!");

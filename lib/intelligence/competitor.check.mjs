import assert from "node:assert/strict";
import {
  exclusionReason,
  discoverCompetitors,
  classifyPageType,
  serpConsensus,
  contentQuality,
  fleschReadingEase,
  onPageSeoChecks,
  detectSiteFeatures,
  featureGaps,
  featureMatrixMarkdown,
} from "./competitor-analysis.ts";

// 1. Discovery filter
assert.equal(exclusionReason("https://en.wikipedia.org/wiki/Uber", []), "aggregator_or_platform");
assert.equal(exclusionReason("https://www.oyelabs.com/blog", ["oyelabs.com"]), "own_site");
assert.equal(exclusionReason("https://mit.edu/x"), "gov_or_edu");
assert.equal(exclusionReason("https://acme.io/tag/apps"), "utility_path");
assert.equal(exclusionReason("https://acme.io/uber-clone"), null);
const d = discoverCompetitors(
  [
    { title: "A", url: "https://acme.io/uber-clone", snippet: "" },
    { title: "A2", url: "https://www.acme.io/other", snippet: "" },
    { title: "R", url: "https://reddit.com/r/x", snippet: "" },
    { title: "B", url: "https://appdupe.com/", snippet: "" },
  ],
  ["oyelabs.com"],
);
assert.deepEqual(d.competitors.map((c) => c.domain), ["acme.io", "appdupe.com"]);
assert.equal(d.thin_landscape, true);

// 2. Page types + consensus
const base = { url: "https://a.io/", title: "", word_count: 400, has_table: false, form_inputs: 0, has_price: false, has_cart_button: false, has_address: false, has_map: false, has_byline_or_date: false, cta_count: 0, nav_link_count: 20, has_process_section: false, has_case_studies: false, schema_types: [] };
assert.equal(classifyPageType({ ...base, url: "https://a.io/uber-vs-lyft", title: "Uber vs Lyft", has_table: true }), "comparison");
assert.equal(classifyPageType({ ...base, url: "https://a.io/blog/post" }), "blog");
assert.equal(classifyPageType({ ...base, url: "https://b.io/blog/best-uber-clone-companies", title: "10 Best Uber Clone App Development Companies in 2026", schema_types: ["LocalBusiness", "BlogPosting"] }), "comparison");
assert.equal(classifyPageType({ ...base, url: "https://b.io/blog/how-to", schema_types: ["LocalBusiness", "BlogPosting"] }), "blog");
assert.equal(classifyPageType({ ...base, schema_types: ["LocalBusiness"] }), "local");
assert.equal(classifyPageType({ ...base, has_case_studies: true }), "service");
assert.equal(classifyPageType({ ...base, schema_types: ["Product"] }), "product");
assert.deepEqual(serpConsensus(["service", "service", "service", "blog"]), { dominant: "service", share: 75, verdict: "strong" });
assert.equal(serpConsensus(["blog", "service", "tool"]).verdict, "fragmented");

// 3. Content quality
const fluff = "In today's fast-paced world, let's dive in and delve into the ever-evolving landscape. Moreover, it's a game-changer.";
const q = contentQuality(fluff);
assert.ok(q.filler_score > 0 && q.ai_pattern_score > 0);
assert.ok(q.flags.includes("thin_content"));
const fre = fleschReadingEase("The cat sat on the mat. ".repeat(10));
assert.ok(fre !== null && fre > 90);
assert.equal(fleschReadingEase("Home Services Pricing About Contact Login ".repeat(10)), null);

// 4. On-page checks
const seo = onPageSeoChecks({ url: "https://a.io/", title: "Uber Clone App Development | Launch in 30 Days", meta_description: "x".repeat(140), h1_count: 1, word_count: 900, schema_types: ["Organization"], page_type: "service", is_homepage: true });
assert.equal(seo.score, 100);

// 5. Features + gaps
const own = detectSiteFeatures([{ url: "https://oyelabs.com/", title: "OyeLabs", headings: ["Our Portfolio"], text: "", schema_types: [], page_type: "service", cta_texts: ["Contact us"], form_inputs: 0 }], []);
const rival = detectSiteFeatures([{ url: "https://acme.io/pricing", title: "Pricing", headings: ["Case Studies", "FAQ"], text: "", schema_types: ["Organization"], page_type: "service", cta_texts: ["Book a demo"], form_inputs: 3 }], ["Intercom"]);
assert.equal(rival.pricing_page && rival.case_studies && rival.live_chat && rival.faq, true);
const gaps = featureGaps([
  { name: "OyeLabs", domain: "oyelabs.com", is_own: true, features: own, tech: [] },
  { name: "Acme", domain: "acme.io", is_own: false, features: rival, tech: [] },
]);
assert.ok(gaps.gaps.some((g) => g.feature === "pricing_page"));
assert.ok(gaps.advantages.includes("portfolio"));
assert.ok(featureMatrixMarkdown([{ name: "Acme", domain: "acme.io", is_own: false, features: rival, tech: [] }]).includes("✅"));

console.log("competitor analysis checks passed!");

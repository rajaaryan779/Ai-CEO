// Run: node lib/marketing/seo.check.mjs
import assert from "node:assert/strict";
import { cleanHtml, clip, htmlToText, internalLinks, isPublicHttpsUrl, pageOutline, parseModelJson, slugify, withCallToAction, wordCount } from "./seo.ts";

assert.equal(
  htmlToText('<p>Intro</p><h2>Cost</h2><ul><li>One</li><li><strong>Two</strong></li></ul><p>See <a href="https://example.com/medical-copilot/">the page</a> &amp; call.</p>'),
  "Intro\n\n## Cost\n\n• One\n• Two\nSee the page (https://example.com/medical-copilot/) & call.",
);

assert.equal(slugify("How Much Does an AI Copilot Cost in 2026?"), "how-much-does-an-ai-copilot-cost-in-2026");
assert.equal(clip("short", 60), "short");
const long = clip("Launch your own clinical document assistant with an on-premise AI copilot in one week", 60);
assert.ok(long.length <= 60 && long.endsWith("…"), long);

assert.deepEqual(parseModelJson('```json\n{"a": 1}\n```'), { a: 1 });
assert.throws(() => parseModelJson("no json here"), /no JSON/);

// Scripts, handlers, styles and unknown tags go; safe links stay.
const dirty = '<h2 onclick="x()">Cost</h2><script>alert(1)</script><p style="c">Hi <a href="javascript:evil()">bad</a> <a href="https://example.com/medical-copilot/" target="_blank">good</a></p><div>wrap</div><img src=x onerror=y>';
assert.equal(cleanHtml(dirty), '<h2>Cost</h2><p>Hi <a>bad</a> <a href="https://example.com/medical-copilot/">good</a></p>wrap');

// The call to action is added once, with the product page when given.
const site = "https://example.com";
const withCta = withCallToAction("<p>Body</p>", { site, productUrl: "https://example.com/medical-copilot/", productName: "medical copilot" });
assert.ok(withCta.includes('href="https://example.com/contact/"'));
assert.ok(withCta.includes('href="https://example.com/medical-copilot/"'));
assert.equal(withCallToAction(withCta, { site }), withCta);
assert.equal(internalLinks(withCta, "https://www.example.com").length, 2);
assert.equal(internalLinks('<a href="https://other.com/x">o</a><a href="/blog/">b</a>', site).length, 1);
assert.equal(wordCount("<p>one two</p><p>three</p>"), 3);

// Refresh plans read public https pages only.
assert.equal(isPublicHttpsUrl("https://example.com/medical-copilot/"), true);
for (const bad of ["http://example.com", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://db.internal/", "file:///etc/passwd", "nonsense"]) {
  assert.equal(isPublicHttpsUrl(bad), false, bad);
}

const outline = pageOutline(
  '<html><head><title>Medical Copilot Script</title><meta name="description" content="Launch a clinical assistant"></head><body><h1>Medical <b>Copilot</b></h1><h2>Features</h2><script>x</script><a class="n" href="https://example.com/contact/">Contact</a><p>Some words here</p></body></html>',
  site,
);
assert.equal(outline.title, "Medical Copilot Script");
assert.equal(outline.meta_description, "Launch a clinical assistant");
assert.deepEqual(outline.h1, ["Medical Copilot"]);
assert.deepEqual(outline.h2, ["Features"]);
assert.equal(outline.internal_links, 1);
assert.ok(!outline.sample.includes("x"), "script text stays out of the sample");
assert.equal(cleanHtml("<p><a href='https://example.com/contact/'>c</a></p>"), '<p><a href="https://example.com/contact/">c</a></p>');

console.log("seo checks passed");

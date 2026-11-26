// Run: node lib/marketing/seo.check.mjs
import assert from "node:assert/strict";
import { cleanHtml, clip, htmlToText, internalLinks, isPublicHttpsUrl, pageOutline, parseModelJson, slugify, withCallToAction, wordCount } from "./seo.ts";

assert.equal(
  htmlToText('<p>Intro</p><h2>Cost</h2><ul><li>One</li><li><strong>Two</strong></li></ul><p>See <a href="https://oyelabs.com/uber-clone/">the page</a> &amp; call.</p>'),
  "Intro\n\n## Cost\n\n• One\n• Two\nSee the page (https://oyelabs.com/uber-clone/) & call.",
);

assert.equal(slugify("How Much Does an Uber Clone Cost in 2026?"), "how-much-does-an-uber-clone-cost-in-2026");
assert.equal(clip("short", 60), "short");
const long = clip("Launch your own ride hailing app with a white label Uber clone script in one week", 60);
assert.ok(long.length <= 60 && long.endsWith("…"), long);

assert.deepEqual(parseModelJson('```json\n{"a": 1}\n```'), { a: 1 });
assert.throws(() => parseModelJson("no json here"), /no JSON/);

// Scripts, handlers, styles and unknown tags go; safe links stay.
const dirty = '<h2 onclick="x()">Cost</h2><script>alert(1)</script><p style="c">Hi <a href="javascript:evil()">bad</a> <a href="https://oyelabs.com/uber-clone/" target="_blank">good</a></p><div>wrap</div><img src=x onerror=y>';
assert.equal(cleanHtml(dirty), '<h2>Cost</h2><p>Hi <a>bad</a> <a href="https://oyelabs.com/uber-clone/">good</a></p>wrap');

// The call to action is added once, with the product page when given.
const site = "https://oyelabs.com";
const withCta = withCallToAction("<p>Body</p>", { site, productUrl: "https://oyelabs.com/uber-clone/", productName: "Uber clone" });
assert.ok(withCta.includes('href="https://oyelabs.com/contact/"'));
assert.ok(withCta.includes('href="https://oyelabs.com/uber-clone/"'));
assert.equal(withCallToAction(withCta, { site }), withCta);
assert.equal(internalLinks(withCta, "https://www.oyelabs.com").length, 2);
assert.equal(internalLinks('<a href="https://other.com/x">o</a><a href="/blog/">b</a>', site).length, 1);
assert.equal(wordCount("<p>one two</p><p>three</p>"), 3);

// Refresh plans read public https pages only.
assert.equal(isPublicHttpsUrl("https://oyelabs.com/uber-clone/"), true);
for (const bad of ["http://oyelabs.com", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://db.internal/", "file:///etc/passwd", "nonsense"]) {
  assert.equal(isPublicHttpsUrl(bad), false, bad);
}

const outline = pageOutline(
  '<html><head><title>Uber Clone Script</title><meta name="description" content="Launch a taxi app"></head><body><h1>Uber <b>Clone</b></h1><h2>Features</h2><script>x</script><a class="n" href="https://oyelabs.com/contact/">Contact</a><p>Some words here</p></body></html>',
  site,
);
assert.equal(outline.title, "Uber Clone Script");
assert.equal(outline.meta_description, "Launch a taxi app");
assert.deepEqual(outline.h1, ["Uber Clone"]);
assert.deepEqual(outline.h2, ["Features"]);
assert.equal(outline.internal_links, 1);
assert.ok(!outline.sample.includes("x"), "script text stays out of the sample");
assert.equal(cleanHtml("<p><a href='https://oyelabs.com/contact/'>c</a></p>"), '<p><a href="https://oyelabs.com/contact/">c</a></p>');

console.log("seo checks passed");

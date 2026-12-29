// Run: node lib/marketing/copy-article.check.mjs
import assert from "node:assert/strict";
import { copyArticle } from "./copy-article.ts";

const a = copyArticle({
  title: "Cost <guide> & more",
  body: '<h2>Cost</h2><p>See <a href="https://example.com/">us</a>.</p><script type="application/ld+json">{"@type":"FAQPage"}</script>\n<!-- ai-ceo:1 -->',
  seo: { seo_title: 'SEO "title"', meta_description: "Short", slug: "cost-guide" },
});
// Pasted elsewhere, code and hidden notes would show up as text.
assert.equal(a.html, '<h2>Cost</h2><p>See <a href="https://example.com/">us</a>.</p>');
assert.match(a.text, /## Cost/);
assert.ok(!/FAQPage|ai-ceo/.test(a.text + a.file));
assert.equal(a.file_name, "cost-guide.html");
assert.match(a.file, /<title>SEO &quot;title&quot;<\/title>/);
assert.match(a.file, /<meta name="description" content="Short">/);
assert.match(a.file, /<h1>Cost &lt;guide&gt; &amp; more<\/h1>/);
assert.deepEqual([a.seo_title, a.meta_description, a.slug], ['SEO "title"', "Short", "cost-guide"]);

// no SEO details, or a slug that isn't safe as a file name
const plain = copyArticle({ title: "Plain", body: "<p>x</p>", seo: null });
assert.deepEqual([plain.seo_title, plain.meta_description, plain.slug, plain.file_name], ["Plain", "", "", "article.html"]);
assert.equal(copyArticle({ title: "P", body: "", seo: { slug: "../a b" } }).file_name, "article.html");
console.log("copy article checks passed");

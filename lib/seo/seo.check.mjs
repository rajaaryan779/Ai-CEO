// Run: node lib/seo/seo.check.mjs
import assert from "node:assert/strict";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { parsePage, pageKey, isQuestion } from "./page.ts";
import { auditSite, aiCrawlerAccess, validateLlmsTxt, snapshotOf, diffPage } from "./audit.ts";
import { scoreReadiness, countStats, phraseCount, keywordDensity, articleGateProblems } from "./readiness.ts";
import { clusterBySerp, planKeyword, buildBrief, linkIdeas, positionOf, pickPages } from "./research.ts";
import { buildSchema, faqFrom, faqSchema, jsonLdScript, schemaProblems } from "./schema.ts";
import { parsePsi, analyzeGsc, signedJwt, rate } from "./google.ts";
import { readCitation, urlsIn } from "./citations.ts";
import { citedPicks, judge, nearestPage, passagesOf, pickPassages } from "./answers.ts";
import { checkQuality } from "./quality.ts";
import { realMentions } from "./mentions.ts";

const filler = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const answer = "A taxi app costs between $20,000 and $60,000 for a first version, depending on the number of apps, the payment options and the maps provider that you choose for the launch.";
const good = `<!doctype html><html lang="en"><head><title>Taxi App Development Cost in 2026 | Acme</title>
<meta name="description" content="${"What a taxi app costs, what drives the price and how long it takes, with real examples from Acme projects for founders."}">
<link rel="canonical" href="https://acme.com/taxi-app-cost/"><meta name="viewport" content="width=device-width"><meta property="og:image" content="https://acme.com/a.png">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":"x","datePublished":"2026-01-01","author":{"@type":"Person","name":"Dana"}}</script></head>
<body><nav><a href="/menu">Menu</a></nav><main><h1>Taxi app development cost</h1><p>Acme builds taxi apps. We shipped 40 projects in 12 countries with 99% uptime.</p>
<h2>How much does a taxi app cost?</h2><p>${answer}</p><h2>What drives the price?</h2><p>${answer}</p><h2>How long does it take?</h2><p>${answer}</p>
<table><tr><td>a</td></tr></table><ul><li>b</li></ul><blockquote>Good.</blockquote>
<p>See <a href="/uber-clone/">our uber clone</a>, <a href="https://study.org/x">study</a> and <a href="https://data.gov/y">data</a>.</p><img src="a.png" alt="x">${`<p>${filler(75)}</p>`.repeat(4)}</main></body></html>`;
const p = parsePage("https://acme.com/taxi-app-cost/", good, { status: 200 });
assert.equal(p.title, "Taxi App Development Cost in 2026 | Acme");
assert.deepEqual(p.h1, ["Taxi app development cost"]);
assert.equal(p.headings.find((h) => h.level === 2).answer, answer);
assert.ok(p.schema_types.includes("BlogPosting"));
assert.ok(p.internal_links.some((l) => l.href === "https://acme.com/uber-clone/"));
assert.equal(p.external_links.length, 2);
assert.ok(p.has_author && p.has_date);
assert.equal(pageKey("https://www.Acme.com/A/?utm_source=x#y"), "acme.com/a");
assert.ok(isQuestion("How much does it cost") && !isQuestion("Our pricing"));

// audit
assert.equal(auditSite([p]).score, 100, JSON.stringify(auditSite([p]).issues));
const bad = parsePage("https://acme.com/bad", `<html><head><meta name="robots" content="noindex"><script type="application/ld+json">{oops</script></head><body><p>short</p><img src="x"></body></html>`, { status: 200 });
const a = auditSite([p, bad]);
const ids = a.issues.map((i) => i.id);
for (const id of ["noindex", "no_title", "no_h1", "thin", "bad_schema", "alt", "no_viewport"]) assert.ok(ids.includes(id), id);
assert.equal(a.issues[0].severity, "critical");
assert.ok(a.score < 100 && a.score >= 0);
assert.ok(auditSite([p, { ...p, url: "https://acme.com/copy/" }]).issues.some((i) => i.id === "dup_title"));
const ai = aiCrawlerAccess("User-agent: PerplexityBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin");
assert.equal(ai.find((x) => x.agent === "PerplexityBot").allowed, false);
assert.equal(ai.find((x) => x.agent === "Googlebot").allowed, true);
assert.deepEqual(validateLlmsTxt("# Acme\n\n- [Home](https://acme.com/)"), []);
assert.equal(validateLlmsTxt("<!doctype html><html>").length, 1);
assert.equal(validateLlmsTxt("hello").length, 2);

// drift
const s = snapshotOf(p);
assert.deepEqual(diffPage(p.url, s, s), []);
assert.equal(diffPage(p.url, s, { ...s, noindex: true })[0].severity, "critical");
assert.deepEqual(diffPage(p.url, s, { ...s, status: 500, title: "Error" }).map((d) => d.field), ["status"]);
assert.deepEqual(diffPage(p.url, { ...s, status: 500 }, { ...s, title: "New title" }).map((d) => d.field), ["status", "title"]);

// readiness
const r = scoreReadiness(p, { brand: "Acme", keyword: "taxi app" });
assert.equal(r.geo, 100, JSON.stringify(r.checks));
assert.equal(r.aeo, 100, JSON.stringify(r.checks));
assert.ok(scoreReadiness(bad).geo < 40 && scoreReadiness(bad).aeo === 0);
assert.equal(countStats("$20,000 and 99% and 99% in 12 countries"), 3);
assert.equal(phraseCount("Uber clone, uber-clone; uber clones", "uber clone"), 2);
assert.equal(keywordDensity("uber clone " + filler(98), "uber clone"), 1);
assert.deepEqual(articleGateProblems({ internalLinks: 2, text: filler(100), keyword: "uber clone" }), []);
assert.equal(articleGateProblems({ internalLinks: 1, text: "uber clone ".repeat(20), keyword: "uber clone" }).length, 2);

// keywords
const res = (...u) => u.map((url) => ({ url, title: url }));
const serps = [
  { keyword: "uber clone", results: res("https://a.com/1", "https://b.com/1", "https://c.com/1", "https://www.acme.com/uber-clone/") },
  { keyword: "uber clone app", results: res("https://a.com/1", "https://b.com/1/", "https://c.com/1") },
  { keyword: "food delivery cost", results: res("https://x.com/1", "https://acme.com/a/", "https://acme.com/b/") },
];
assert.deepEqual(clusterBySerp(serps).map((c) => c.keywords), [["uber clone", "uber clone app"], ["food delivery cost"]]);
assert.equal(positionOf(serps[0], "acme.com"), 4);
assert.equal(planKeyword(serps[0], "acme.com", []).action, "improve");
assert.equal(planKeyword(serps[1], "acme.com", ["https://acme.com/uber-clone-app/"]).action, "improve");
assert.equal(planKeyword(serps[1], "acme.com", ["https://acme.com/about/"]).action, "create");
assert.equal(planKeyword(serps[2], "acme.com", []).action, "merge");
assert.equal(planKeyword(serps[1], "acme.com", ["https://acme.com/uber-clone/", "https://acme.com/uber-clone-cost/"]).page, "https://acme.com/uber-clone/");
const rival = (n) => parsePage(`https://r${n}.com/p`, `<html><body><main><h1>Uber clone</h1><h2>Core features of the app</h2><p>${filler(900)}</p><h2>How much does it cost to build?</h2><p>x</p></main></body></html>`, { status: 200 });
const b = buildBrief("uber clone", [rival(1), rival(2)], ["is an uber clone legal"]);
assert.equal(b.sections[0].used_by, 2);
assert.ok(b.sections.every((s) => s.used_by > 1));
assert.equal(b.questions.length, 2);
assert.equal(b.target_words, 900);
const li = linkIdeas("https://acme.com/uber-clone/", ["uber clone"], [p, parsePage("https://acme.com/blog/x/", "<html><body><main><p>Our Uber-clone script is ready to launch today.</p></main></body></html>", { status: 200 })]);
assert.equal(li.inbound.length, 1);
assert.deepEqual(li.ideas.map((i) => i.anchor), ["Uber-clone"]);

// schema
const sc = buildSchema(p, { name: "Acme", url: "https://acme.com" }, "article");
assert.deepEqual(sc.skipped, ["Article"]);
assert.deepEqual(sc.graph.map((n) => n["@type"]), ["Organization", "BreadcrumbList", "FAQPage"]);
assert.deepEqual(schemaProblems(sc.graph), []);
assert.equal(faqFrom(p).length, 3);
assert.ok(!jsonLdScript([{ "@type": "X", name: "</script><b>" }]).slice(8, -9).includes("</script>"));

// google
const psi = parsePsi("https://acme.com", "mobile", { loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2600 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } }, lighthouseResult: { categories: { performance: { score: 0.42 } }, audits: { x: { title: "Unused JS", details: { overallSavingsMs: 900 } } } } });
assert.equal(psi.lab_score, 42);
assert.equal(psi.vitals.lcp.rating, "needs improvement");
assert.equal(psi.vitals.cls.value, 0.05);
assert.equal(psi.opportunities[0].saves, "900 ms");
assert.equal(parsePsi("x", "mobile", {}).field, "none");
assert.equal(rate("inp", 501), "poor");
const g = (keys, clicks, impressions, position) => ({ keys, clicks, impressions, ctr: clicks / impressions, position });
const gsc = analyzeGsc(
  { pages: [g(["/a"], 50, 1000, 5), g(["/b"], 30, 500, 4)], queries: [g(["q1"], 5, 300, 8), g(["q2"], 1, 400, 2)], pairs: [g(["q1", "/a"], 3, 200, 8), g(["q1", "/b"], 2, 100, 9), g(["q2", "/a"], 1, 400, 2)] },
  { pages: [g(["/a"], 100, 1000, 4), g(["/b"], 31, 500, 4), g(["/gone"], 20, 100, 4)] },
);
assert.deepEqual(gsc.losing.map((x) => [x.page, x.change_pct]), [["/a", -50], ["/gone", -100]]);
assert.deepEqual(gsc.striking.map((x) => x.query), ["q1"]);
assert.deepEqual(gsc.low_ctr.map((x) => x.query), ["q2"]);
assert.deepEqual(gsc.competing.map((x) => x.pages), [["/a", "/b"]]);
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwt = signedJwt({ client_email: "a@b.c", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) }, "scope", 1000).split(".");
assert.ok(createVerify("RSA-SHA256").update(`${jwt[0]}.${jwt[1]}`).verify(publicKey, Buffer.from(jwt[2], "base64url")));

// citations
assert.deepEqual(urlsIn("see https://a.com/x, (https://b.com) and https://a.com/x."), ["https://a.com/x", "https://b.com"]);
const c = readCitation("t", "q", { text: "Try Acme or Rivalry Inc.", urls: ["https://b.com/1", "https://b.com/2", "https://www.acme.com/z"] }, { host: "acme.com", names: ["Acme"] }, [{ name: "Rival", domain: "rival.com" }, { name: "B", domain: "b.com" }]);
assert.deepEqual([c.mentioned, c.cited, c.position, c.cited_url], [true, true, 2, "https://www.acme.com/z"]);
assert.deepEqual(c.competitors, ["B"]);
console.log("seo engine checks passed");

// template parts that are not the page's content, and which pages an audit reads
const tpl = parsePage("https://acme.com/t", `<html><body class="has-sidebar"><div class="wrap no-sidebar"><h1>T</h1><p>${filler(40)}</p></div><div id="cookie-law-bar"><table><tr><td>c</td></tr></table></div><div class="site-footer"><ul><li>f</li></ul></div></body></html>`);
assert.deepEqual([tpl.tables, tpl.lists, tpl.word_count], [0, 0, 41]);
const picked = pickPages("https://acme.com/", ["https://acme.com", "https://acme.com/author/x/", "https://acme.com/blog/a/", "https://acme.com/blog/b/", "https://acme.com/blog/c/", "https://acme.com/uber-clone/", "https://acme.com/pricing/"], 5);
assert.deepEqual(picked, ["https://acme.com/", "https://acme.com/pricing/", "https://acme.com/uber-clone/", "https://acme.com/blog/a/", "https://acme.com/blog/b/"]);
console.log("page selection checks passed");

// what publish_article adds to an approved article body
{
  const html = `<p>Intro.</p><h2>What is it?</h2><p>${answer}</p><h3>How long does it take?</h3><p>${answer}</p><h2>Start your project</h2><p>Book a call.</p>`;
  const faq = faqFrom(parsePage("https://site.example/", html));
  assert.deepEqual(faq.map((f) => f.q), ["What is it?", "How long does it take?"]);
  assert.ok(jsonLdScript([faqSchema(faq)]).includes('"@type":"FAQPage"'));
}

// ---------- answer engine ----------
{
  const page = (url, body) => parsePage(url, `<html><head><title>t</title></head><body><main>${body}</main></body></html>`);
  const q = "How much does taxi app development cost?";
  const strong = "<h2>How much does taxi app development cost?</h2><p>Taxi app development cost is between $15,000 and $60,000 for most teams, and the taxi app cost depends on the number of platforms, the features and the location of the developers.</p>";
  const weak = "<h2>Our story</h2><p>We are a friendly group of people who love building great products for every kind of customer in every part of the world, taxi firms among them.</p>";
  const filler = page("https://other.com/a", "<h2>Recipes</h2><p>Bake the bread for forty minutes at a high heat, then leave it to cool on a rack before you cut it into thick slices.</p>");
  const rival = page("https://rival.com/cost", strong);
  const mine = page("https://www.acme.com/taxi-cost/", strong);
  assert.equal(passagesOf(rival)[0].heading, q);
  assert.equal(judge(q, [rival, mine, filler], "acme.com", null).verdict, "picked");
  assert.equal(judge(q, [rival, page("https://acme.com/about", weak), filler], "acme.com", null).verdict, "outranked");
  assert.equal(judge(q, [rival, filler], "acme.com", mine).verdict, "good_but_not_found");
  assert.equal(judge(q, [rival, filler], "acme.com", page("https://acme.com/taxi", weak)).verdict, "too_weak");
  assert.equal(judge(q, [rival, filler], "acme.com", null).verdict, "no_page");
  // A look-alike host is not ours.
  assert.equal(judge(q, [page("https://notacme.com/x", strong), filler], "acme.com", null).verdict, "no_page");
  const banner = page("https://ad.com/", `<p>${"Taxi app development cost offer today. ".repeat(12)}</p>`);
  assert.equal(passagesOf(banner).length, 0, "a repeated banner is not an answer");
  assert.equal(nearestPage("how to choose a taxi app development company", ["https://acme.com/how-to-choose-an-ios-app-development-company/", "https://acme.com/taxi-app/"]), "https://acme.com/taxi-app/");
  assert.equal(page("https://toc.com/", `<ul><li><a href="#a">What is a taxi app?</a></li><li>Costs from $15,000, <a href="/p">see prices</a></li></ul>`).blocks.length, 1, "menu links are not content");
  assert.ok(!passagesOf(page("https://toc.com/", `<ul><li>What is a taxi app?</li></ul><h2>What is a taxi app?</h2><p>A taxi app lets riders book a car from a phone and lets drivers accept the trip and get paid.</p>`)).some((x) => x.text.includes("What is a taxi app?")));
  const many = Array.from({ length: 5 }, (_, i) => ({ url: `https://one.com/${i}`, heading: "", text: "", score: 5 }));
  assert.equal(pickPassages(many).length, 2, "at most two passages per site");
  assert.deepEqual(citedPicks("A [2]. B [1, 3]. C [2] [9].", ["a", "b", "c"]), ["b", "a", "c"]);
  assert.equal(nearestPage(q, ["https://acme.com/", "https://acme.com/taxi-app-development/", "https://acme.com/food/"]), "https://acme.com/taxi-app-development/");
  assert.equal(nearestPage(q, ["https://acme.com/contact/"]), null);
  assert.equal(nearestPage("best uber clone app development company", ["https://acme.com/mvp-app-development-company/", "https://acme.com/uber-clone/", "https://acme.com/blog/uber-clone-cost-guide/"]), "https://acme.com/uber-clone/");
}

// ---------- content quality ----------
{
  const long = `This sentence ${"keeps going on and on ".repeat(8)}until it ends.`;
  const same = "<p>The very same paragraph appears here twice, word for word, which helps nobody who reads the page.</p>";
  const q = checkQuality(parsePage("https://acme.com/a", `<h1>T</h1><p>Our cutting-edge platform is a game changer. It's worth noting that 40% of 2 million riders agree.</p>
    <p>Demand grew 30% last year, says <a href="https://stats.org/r">Stats</a>.</p><p>See <a href="/b">our page</a>: 90% of clients stay.</p>
    <p>The app costs $15,000 and takes 3 weeks, with 100% code ownership.</p><ul><li><p>Nested text.</p></li></ul><p>${long}</p>${same}${same}`));
  assert.deepEqual(q.stock_phrases.map((p) => p.found.toLowerCase()).sort(), ["cutting-edge", "game changer", "it's worth noting that"].sort());
  assert.equal(q.unsourced_claims.length, 2, JSON.stringify(q.unsourced_claims)); // outside link counts as a source, our own link and our own price do not
  assert.equal(q.long_sentences.length, 1);
  assert.equal(q.repeated.length, 1);
  assert.equal(checkQuality(parsePage("https://acme.com/a", "<p>Plain​ text.</p>")).hidden_characters, 1);
}

// ---------- brand mentions ----------
{
  const r = (url, title) => ({ url, title, snippet: "" });
  const hits = realMentions([
    r("https://www.reddit.com/r/startups/x", "Has anyone used Oyelabs?"),
    r("https://www.reddit.com/r/startups/y", "Best taxi apps"),
    r("https://example.com/oyelabs", "Oyelabs review"),
    r("https://notreddit.com/z", "Oyelabs"),
  ], "reddit.com", ["Oye Labs", "oyelabs"]);
  assert.deepEqual(hits.map((h) => h.url), ["https://www.reddit.com/r/startups/x"]);
  assert.equal(realMentions([r("https://reddit.com/a", "Basecamp tips")], "reddit.com", ["Base"]).length, 0);
}
console.log("seo answers, quality and mentions checks passed");

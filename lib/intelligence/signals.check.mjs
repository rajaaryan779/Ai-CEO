// Run: node lib/intelligence/signals.check.mjs
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { expansionQueries, parseAutocomplete, classifyIntent, headTerm, buildKeywordUniverse } from "./keywords.ts";
import { parsePriceNumber, normalizePeriod, extractPricing, findPricingLinks, looksLikePricingPath, diffPricing, parseWaybackCdx, pickEvenly, dropComparisonEchoes } from "./pricing.ts";
import { decodeSitemapBytes, parseSitemapEntries, diffSitemaps, nextSitemapSnapshot, trustedEntries, sitemapMap, siteTerms, contentGaps, firstSegment } from "./site-changes.ts";
import { parseGoogleNewsRss, parseGdeltArtlist, parseGdeltTimeline, gdeltDate, dedupeArticles, dailyCounts, detectSpikes, weeklyCounts } from "./news.ts";
import { parseHnHits, parseRedditListing, stripHtml, topByEngagement, redditTimeWindow } from "./community.ts";
import { findAtsBoards, findCareersLinks, parseGreenhouse, parseLever, parseAshby, countBy, keywordHits, diffRoles, atsApiUrl } from "./hiring.ts";

// 0. Comparison-table echoes are dropped, real plans and unmatched generic rows kept
{
  const P = (name, price) => ({ name, price, currency: "USD", period: "month", source: "text" });
  const out = dropComparisonEchoes([P("Free", 0), P("Plus", 10), P("Business", 20), P("Plans and features", 0), P("Plans and features", 10), P("Compare plans", 99)]);
  assert.deepEqual(out.map((p) => p.name), ["Free", "Plus", "Business", "Compare plans"]);
}

// 1. Keywords
const qs = expansionQueries("Uber Clone App");
assert.equal(qs[0], "uber clone app");
assert.ok(qs.includes("how uber clone app") && qs.includes("uber clone app vs") && qs.includes("uber clone app near me"));
assert.ok(qs.includes("uber clone app a") && qs.includes("uber clone app z"));
assert.equal(qs.length, 1 + 5 + 6 + 26);
assert.deepEqual(parseAutocomplete(["uber clone", ["Uber Clone App", "uber clone script"]]), ["uber clone app", "uber clone script"]);
assert.deepEqual(parseAutocomplete(["a b", "c"]), ["a b", "c"]);
assert.deepEqual(parseAutocomplete([{ phrase: "x y" }]), ["x y"]);
assert.deepEqual(parseAutocomplete({}), []);
assert.equal(classifyIntent("how to build an uber clone"), "question");
assert.equal(classifyIntent("uber clone vs custom app"), "comparison");
assert.equal(classifyIntent("apps like uber"), "comparison");
assert.equal(classifyIntent("uber clone app cost"), "commercial");
assert.equal(classifyIntent("how much does an uber clone cost"), "commercial");
assert.equal(classifyIntent("app developers near me"), "local");
assert.equal(classifyIntent("uber clone github"), "informational");
assert.equal(headTerm("uber clone app development", "uber clone app"), "development");
assert.equal(headTerm("uber clone app", "uber clone app"), "(seed)");
const uni = buildKeywordUniverse("uber clone app", [
  { source: "ac", keywords: ["uber clone app", "Uber Clone App ", "uber clone app cost", "uber clone app cost india", "uber clone app github", "how to make uber clone app?"] },
  { source: "sugg", keywords: ["uber clone app cost", "uber clone app development"] },
]);
assert.equal(uni.keywords.length, 6);
assert.deepEqual(uni.keywords.find((k) => k.keyword === "uber clone app cost").sources, ["ac", "sugg"]);
assert.equal(uni.clusters[0].head, "cost");
assert.equal(uni.clusters[0].size, 2);
assert.ok(uni.clusters.some((c) => c.head === "other" && c.keywords.includes("uber clone app github")));
assert.equal(uni.intents.commercial, 2);
assert.equal(uni.intents.question, 1);

// 2. Pricing
assert.equal(parsePriceNumber("1,299.00"), 1299);
assert.equal(parsePriceNumber("1.299,00"), 1299);
assert.equal(parsePriceNumber("9,99"), 9.99);
assert.equal(parsePriceNumber("1 299"), 1299);
assert.equal(parsePriceNumber("12"), 12);
assert.equal(parsePriceNumber("10,000"), 10000);
assert.equal(parsePriceNumber("abc"), null);
assert.equal(normalizePeriod("per user / month"), "user/month");
assert.equal(normalizePeriod("/mo"), "month");
assert.equal(normalizePeriod("annually"), "year");
assert.equal(normalizePeriod(""), null);
const ldHtml = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Pro","offers":{"@type":"Offer","price":"29.00","priceCurrency":"USD"}}</script>
<script type="application/ld+json">{"@type":"Product","name":"Suite","offers":{"@type":"AggregateOffer","lowPrice":"10","highPrice":"99","priceCurrency":"EUR"}}</script></head><body></body></html>`;
const ld = extractPricing(ldHtml);
assert.equal(ld.method, "json-ld");
assert.deepEqual(ld.plans.map((p) => [p.name, p.price, p.currency]), [["Pro", 29, "USD"], ["Suite (low)", 10, "EUR"], ["Suite (high)", 99, "EUR"]]);
const microHtml = `<div itemscope itemtype="https://schema.org/Offer"><span itemprop="name">Basic</span><meta itemprop="price" content="19.99"><meta itemprop="priceCurrency" content="GBP"></div>`;
const micro = extractPricing(microHtml);
assert.equal(micro.method, "microdata");
assert.deepEqual(micro.plans.map((p) => [p.name, p.price, p.currency]), [["Basic", 19.99, "GBP"]]);
const textHtml = `<body><script>var x = "$999";</script><h2>Free</h2><p>$0 / month</p>
<h3>Plus</h3><div><span>$</span>10</div><p>$12 per user/month</p>
<h3>Business</h3><p>€1.299,00 /yr</p><p>INR 499</p>
<p>Our customers saved $10,000 last year with our amazing product and you can too if you sign up today!</p></body>`;
const text = extractPricing(textHtml);
assert.equal(text.method, "text");
assert.deepEqual(
  text.plans.map((p) => [p.name, p.price, p.currency, p.period]),
  [["Free", 0, "USD", "month"], ["Plus", 10, "USD", null], ["Plus", 12, "USD", "user/month"], ["Business", 1299, "EUR", "year"], ["Business", 499, "INR", null]],
);
assert.equal(extractPricing("<h2>Pricing</h2><p>Contact sales</p>").method, "none");
const headed = extractPricing("<h3>Pro, $79 /mo</h3><p>Everything</p><h3>Could we really add 500 users and run unlimited projects for $329/month?</h3><p>You can buy an extra 1 TB for $50/month if you ever need it.</p>");
assert.deepEqual(headed.plans.map((p) => [p.name, p.price, p.period]), [["Pro", 79, "month"]]);
assert.deepEqual(
  findPricingLinks(`<a href="/about">About</a><a href="/pricing">Pricing</a><a href="https://other.com/pricing">x</a><a href="/en/plans-and-pricing">Plans</a>`, "https://www.acme.io/"),
  ["https://www.acme.io/pricing", "https://www.acme.io/en/plans-and-pricing"],
);
// a product page that only contains the word is not a plans page; link text "Pricing" still counts
assert.deepEqual(
  findPricingLinks(`<a href="/products/pricing-intelligence">Pricing Intelligence</a><a href="/go?to=x">Pricing</a><a href="/plans.html">See plans</a>`, "https://acme.io/"),
  ["https://acme.io/go?to=x", "https://acme.io/plans.html"],
);
assert.equal(looksLikePricingPath("/en/pricing/"), true);
assert.equal(looksLikePricingPath("/pricing-intelligence"), false);
assert.equal(looksLikePricingPath("/blog/how-we-set-plans"), false);
const pd = diffPricing(
  [{ name: "Plus", price: 10, currency: "USD", period: "month", source: "text" }, { name: "Old", price: 5, currency: "USD", period: null, source: "text" }],
  [{ name: "Plus", price: 12, currency: "USD", period: "month", source: "text" }, { name: "Team", price: 20, currency: "USD", period: "month", source: "text" }],
);
assert.deepEqual(pd.changed, [{ name: "Plus", period: "month", currency: "USD", from: 10, to: 12, pct: 20 }]);
assert.deepEqual(pd.added.map((p) => p.name), ["Team"]);
assert.deepEqual(pd.removed.map((p) => p.name), ["Old"]);
const cdx = parseWaybackCdx([["timestamp", "original", "digest"], ["20240101000000", "https://acme.io/pricing", "A"], ["20250101000000", "https://acme.io/pricing", "B"], ["bad", "x", "C"]]);
assert.equal(cdx.length, 2);
assert.equal(cdx[1].digest, "B");
assert.deepEqual(parseWaybackCdx([]), []);
assert.deepEqual(pickEvenly([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3), [1, 6, 10]);
assert.deepEqual(pickEvenly([1, 2], 6), [1, 2]);

// 3. Sitemaps, diff, gzip, content gap
const xml = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
<url><loc>https://www.acme.io/blog/uber-clone-cost</loc><lastmod>2026-12-01</lastmod></url>
<url><loc><![CDATA[https://acme.io/pricing/]]></loc><lastmod>2026-12-05</lastmod></url>
<url><loc>https://acme.io/blog/taxi-app-features</loc><news:news><news:title>Taxi App Features Guide</news:title></news:news></url></urlset>`;
const parsed = parseSitemapEntries(xml);
assert.equal(parsed.entries.length, 3);
assert.equal(parsed.entries[0].lastmod, "2026-12-01");
assert.equal(parsed.entries[2].title, "Taxi App Features Guide");
assert.equal(decodeSitemapBytes(gzipSync(Buffer.from(xml))), xml);
assert.equal(decodeSitemapBytes(Buffer.from("plain")), "plain");
// a gzip bomb is refused instead of inflated
assert.throws(() => decodeSitemapBytes(gzipSync(Buffer.alloc(2048)), 1024), /inflates to more than/);
const idx = parseSitemapEntries(`<sitemapindex><sitemap><loc>https://acme.io/post-sitemap.xml.gz</loc></sitemap></sitemapindex>`);
assert.deepEqual(idx.sitemaps, ["https://acme.io/post-sitemap.xml.gz"]);
const map = sitemapMap(parsed.entries);
assert.deepEqual(Object.keys(map), ["https://acme.io/blog/uber-clone-cost", "https://acme.io/pricing", "https://acme.io/blog/taxi-app-features"]);
const sd = diffSitemaps(
  { "https://acme.io/blog/uber-clone-cost": "2026-11-01", "https://acme.io/pricing": "2026-12-05", "https://acme.io/old": "" },
  parsed.entries,
);
assert.deepEqual(sd.added, ["https://acme.io/blog/taxi-app-features"]);
assert.deepEqual(sd.removed, ["https://acme.io/old"]);
assert.deepEqual(sd.updated, ["https://acme.io/blog/uber-clone-cost"]);
assert.deepEqual(sd.by_section["/blog"], { added: 1, removed: 0, updated: 1 });
// a sitemap file failed: missing URLs are not "removed", and the baseline keeps them
const prevSnap = { "https://acme.io/blog/uber-clone-cost": "2026-11-01", "https://acme.io/pricing": "2026-12-05", "https://acme.io/old": "" };
const partialDiff = diffSitemaps(prevSnap, parsed.entries, false);
assert.deepEqual(partialDiff.removed, []);
assert.deepEqual(partialDiff.added, ["https://acme.io/blog/taxi-app-features"]);
assert.equal(partialDiff.by_section["/old"], undefined);
const carried = nextSitemapSnapshot(prevSnap, parsed.entries, false);
assert.equal(carried["https://acme.io/old"], "");
assert.equal(carried["https://acme.io/blog/uber-clone-cost"], "2026-12-01");
assert.deepEqual(diffSitemaps(carried, parsed.entries.slice(0, 1), false).added, []);
// After a partial baseline only pages dated since then count as new.
assert.deepEqual(
  trustedEntries({ "https://a.io/known": "" }, "2026-12-10T08:00:00Z", [
    { loc: "https://a.io/known" },
    { loc: "https://a.io/old", lastmod: "2025-01-01" },
    { loc: "https://a.io/undated" },
    { loc: "https://a.io/new", lastmod: "2026-12-12T00:00:00Z" },
  ]).map((e) => e.loc),
  ["https://a.io/known", "https://a.io/new"],
);
assert.ok(!("https://acme.io/old" in nextSitemapSnapshot(prevSnap, parsed.entries, true)));
assert.deepEqual(Object.keys(nextSitemapSnapshot(null, parsed.entries, false)).length, 3);
assert.equal(firstSegment("https://acme.io/"), "/");
const terms = siteTerms(parsed.entries);
assert.equal(terms.get("uber clone").freq, 1);
assert.ok(terms.has("taxi app"));
assert.ok(!terms.has("blog"));
const e = (paths) => paths.map((p) => ({ loc: `https://x.io${p}` }));
const gaps = contentGaps(e(["/blog/uber-clone-app-cost"]), [
  { domain: "a.io", entries: e(["/blog/food-delivery-app-cost", "/food-delivery-app", "/tag/food-delivery"]) },
  { domain: "b.io", entries: e(["/food-delivery-app-features", "/uber-clone-cost"]) },
  { domain: "c.io", entries: e(["/grocery-app"]) },
]);
assert.equal(gaps[0].term, "delivery app");
assert.deepEqual(gaps[0].competitors, ["a.io", "b.io"]);
assert.ok(gaps.some((g) => g.term === "food delivery"));
assert.ok(!gaps.some((g) => g.term === "uber clone" || g.term === "cost"));
assert.ok(!gaps.some((g) => g.term === "grocery"));
// a lone word that is only part of a listed two-word topic, or is short, is noise
assert.ok(!gaps.some((g) => g.term === "food" || g.term === "delivery"));
const noisy = contentGaps(e(["/about"]), [
  { domain: "a.io", entries: e(["/car-wash-app", "/south-africa-office", "/crm"]) },
  { domain: "b.io", entries: e(["/car-wash-booking", "/south-africa", "/crm-tool"]) },
]);
assert.ok(noisy.some((g) => g.term === "car wash") && noisy.some((g) => g.term === "south africa"));
assert.ok(!noisy.some((g) => ["car", "wash", "south", "africa", "crm"].includes(g.term)));

// 4. News
const rss = `<rss><channel><item><title>Uber launches X - Reuters</title><link>https://news.google.com/articles/1</link><pubDate>Tue, 08 Dec 2026 10:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item>
<item><title><![CDATA[Uber &amp; Lyft results - The Verge]]></title><link>https://news.google.com/articles/2</link><pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate><source url="https://theverge.com">The Verge</source></item></channel></rss>`;
const news = parseGoogleNewsRss(rss);
assert.deepEqual(news.map((a) => [a.title, a.source, a.published_at.slice(0, 10)]), [["Uber launches X", "Reuters", "2026-12-08"], ["Uber & Lyft results", "The Verge", "2026-12-09"]]);
assert.equal(gdeltDate("20261210T153000Z"), "2026-12-10T15:30:00.000Z");
const gd = parseGdeltArtlist({ articles: [{ url: "https://www.reuters.com/x/", title: "Uber launches X", domain: "reuters.com", seendate: "20261208T120000Z" }, { url: "https://b.com/y", title: "Other", seendate: "20261209T000000Z" }] });
assert.equal(gd.length, 2);
assert.deepEqual(parseGdeltArtlist("Please limit requests"), []);
const tl = parseGdeltTimeline({ timeline: [{ series: "Volume Intensity", data: [{ date: "20261208T000000Z", value: 0.1 }, { date: "20261208T120000Z", value: 0.3 }, { date: "20261209T000000Z", value: 0.5 }] }] });
assert.deepEqual(tl, [{ date: "2026-12-08", value: 0.2 }, { date: "2026-12-09", value: 0.5 }]);
const dd = dedupeArticles([...news, ...gd]);
assert.equal(dd.length, 3); // "Uber launches X" from GDELT is a duplicate title
const daily = dailyCounts(["2026-12-09T10:00:00Z", "2026-12-09T11:00:00Z", "2026-12-10T00:00:00Z", "2025-01-01T00:00:00Z"], 3, new Date("2026-12-10T12:00:00Z"));
assert.deepEqual(daily, [{ date: "2026-12-08", value: 0 }, { date: "2026-12-09", value: 2 }, { date: "2026-12-10", value: 1 }]);
const series = [1, 2, 1, 2, 1, 2, 1, 9, 1].map((value, i) => ({ date: `d${i}`, value }));
const spikes = detectSpikes(series, { window: 7, threshold: 2, minStd: 1 });
assert.equal(spikes.length, 1);
assert.equal(spikes[0].date, "d7");
assert.equal(spikes[0].trailing_mean, 1.43);
assert.equal(spikes[0].z, 7.57);
assert.deepEqual(detectSpikes([0, 0, 0, 0, 1].map((value, i) => ({ date: `${i}`, value })), { minStd: 1 }), []);
assert.deepEqual(weeklyCounts(["2026-12-07T00:00:00Z", "2026-12-13T23:00:00Z", "2026-12-14T00:00:00Z"]), [{ week: "2026-12-07", value: 2 }, { week: "2026-12-14", value: 1 }]);

// 5. Community
const hn = parseHnHits({
  hits: [
    { objectID: "1", title: "Show HN: White label app", url: "https://x.com", points: 50, num_comments: 10, created_at_i: 1765000000, _tags: ["story"] },
    { objectID: "2", story_title: "Show HN: White label app", story_id: 1, comment_text: "<p>I &#x27;d pay &amp; use it</p>", created_at_i: 1765000100, _tags: ["comment"] },
  ],
});
assert.equal(hn.length, 2);
assert.equal(hn[0].type, "story");
assert.equal(hn[1].type, "comment");
assert.equal(hn[1].title, "Show HN: White label app");
assert.equal(hn[1].text, "I 'd pay & use it");
assert.equal(hn[1].thread_url, "https://news.ycombinator.com/item?id=1");
assert.equal(stripHtml("<i>a</i>&lt;b&gt;"), "a <b>");
const rd = parseRedditListing({ data: { children: [{ data: { id: "abc", title: "Best white label app?", permalink: "/r/startups/comments/abc/x/", subreddit_name_prefixed: "r/startups", score: 7, num_comments: 100, created_utc: 1765000200 } }] } });
assert.equal(rd[0].thread_url, "https://www.reddit.com/r/startups/comments/abc/x/");
assert.equal(rd[0].community, "r/startups");
assert.deepEqual(topByEngagement([...hn, ...rd], 2).map((p) => p.id), ["reddit:abc", "hn:1"]);
assert.equal(redditTimeWindow(30), "month");
assert.equal(redditTimeWindow(7), "week");

// 6. Hiring
assert.deepEqual(
  findAtsBoards(`<a href="https://boards.greenhouse.io/stripe/jobs/1">x</a><iframe src="https://boards.greenhouse.io/embed/job_board?for=acme"></iframe>
  <a href="https://jobs.lever.co/netflix">x</a><a href="https://jobs.ashbyhq.com/openai/123">x</a><a href="https://job-boards.greenhouse.io/stripe">dup</a>`),
  [{ ats: "greenhouse", token: "stripe" }, { ats: "greenhouse", token: "acme" }, { ats: "lever", token: "netflix" }, { ats: "ashby", token: "openai" }],
);
assert.deepEqual(findCareersLinks(`<a href="/careers">Careers</a><a href="/about">About</a><a href="https://other.com/jobs">Jobs</a>`, "https://acme.io/"), ["https://acme.io/careers"]);
const gh = parseGreenhouse({ jobs: [{ id: 1, title: "ML Engineer", first_published: "2026-12-01T00:00:00Z", absolute_url: "https://x/1", location: { name: "Remote - US" }, departments: [{ name: "Engineering" }] }, { id: 2, title: "Enterprise Account Executive", location: { name: "London" }, departments: [] }] });
assert.deepEqual(gh.map((r) => [r.id, r.department, r.remote]), [["greenhouse:1", "Engineering", true], ["greenhouse:2", "Unspecified", false]]);
const lv = parseLever([{ id: "a", text: "SDR", createdAt: 1765000000000, hostedUrl: "https://jobs.lever.co/x/a", workplaceType: "remote", categories: { team: "Sales", location: "Berlin" } }]);
assert.deepEqual([lv[0].department, lv[0].location, lv[0].remote, lv[0].posted_at.slice(0, 4)], ["Sales", "Berlin", true, "2025"]);
const ab = parseAshby({ jobs: [{ id: "z", title: "Product Designer", department: "Design", location: "NYC", isRemote: false, publishedAt: "2026-12-02", jobUrl: "https://jobs.ashbyhq.com/x/z" }, { id: "h", title: "Hidden", isListed: false }] });
assert.equal(ab.length, 1);
assert.equal(ab[0].department, "Design");
const roles = [...gh, ...lv, ...ab];
assert.deepEqual(countBy(roles, "department")[0], { name: "Design", count: 1 });
const kh = keywordHits(roles);
assert.equal(kh.ai.count, 1);
assert.equal(kh.sales.count, 2);
assert.equal(kh.enterprise.count, 1);
const rdiff = diffRoles(gh, [gh[0], ...lv]);
assert.deepEqual(rdiff.opened.map((r) => r.id), ["lever:a"]);
assert.deepEqual(rdiff.closed.map((r) => r.id), ["greenhouse:2"]);
assert.deepEqual(rdiff.new_locations, ["Berlin"]);
assert.equal(atsApiUrl({ ats: "lever", token: "netflix" }), "https://api.lever.co/v0/postings/netflix?mode=json");

console.log("intelligence signals checks passed");

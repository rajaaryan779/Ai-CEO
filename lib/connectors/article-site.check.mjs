// Run: node lib/connectors/article-site.check.mjs
import assert from "node:assert/strict";
import * as sites from "./article-site.ts";

const wpEnv = { WORDPRESS_URL: "https://example.com/", WORDPRESS_USER: "bot", WORDPRESS_APP_PASSWORD: "abcd EFGH" };
const ownEnv = { BLOG_SITE_URL: "https://shop.example.org/api/ai-ceo", BLOG_SITE_SECRET: "x".repeat(40) };

// --- one main website ---
assert.equal(sites.resolveSite({}), null);
assert.deepEqual([sites.resolveSite(wpEnv).kind, sites.resolveSite(wpEnv).site], ["wordpress", "https://example.com"]);
assert.deepEqual([sites.resolveSite(ownEnv).kind, sites.resolveSite(ownEnv).site], ["custom", "https://shop.example.org"]);
assert.throws(() => sites.resolveSite({ ...wpEnv, ...ownEnv }), /Two websites are set up/);
assert.throws(() => sites.resolveSite({ WORDPRESS_URL: "https://example.com" }), /half set up/);

assert.deepEqual([sites.connectedSite({}), sites.connectedSite(ownEnv)?.site, sites.connectedSite({ ...wpEnv, ...ownEnv })], [null, "https://shop.example.org", null]);

// --- the line on the approval card ---
const record = { kind: "custom", site: "https://shop.example.org", post_id: "a", status: "draft", url: "", content_hash: "h", sent_at: "" };
assert.equal(sites.destinationLine({}), "Practice run: no website connected");
assert.equal(sites.destinationLine(wpEnv), "Goes to: example.com, as a draft");
assert.equal(sites.destinationLine({ ...ownEnv, BLOG_SITE_POST_STATUS: "publish" }), "Goes to: shop.example.org, live");
assert.match(sites.destinationLine({ ...wpEnv, ...ownEnv }), /Two websites/);
assert.match(sites.destinationLine(ownEnv, { site_post: record }), /Updates the post already on shop\.example\.org\. If it is live, readers see the change straight away/);
// same address, but the site moved from WordPress to a custom one
assert.equal(sites.destinationLine(ownEnv, { site_post: { ...record, kind: "wordpress", post_id: 42 } }), "Goes to: shop.example.org, as a draft. An older copy is on shop.example.org");
assert.equal(sites.destinationLine({}, { site_post: record }), "Practice run: no website connected");
// sent earlier, but to a different website than the one connected now
assert.equal(sites.destinationLine(wpEnv, { site_post: record }), "Goes to: example.com, as a draft. An older copy is on shop.example.org");

// --- what the app is told ---
const sent = (status, live_at = null, kind = "wordpress") => ({ post: { ...record, kind, status, url: "https://example.com/?p=5" }, created: true, live_at });
const practice = sites.articleOutcome(null, "Guide");
assert.deepEqual([practice.status, practice.clearSchedule, practice.published_at], ["approved", false, null]);
assert.match(practice.summary, /^Practice run: nothing was sent.*Campaigns page/);
const draft = sites.articleOutcome(sent("draft"), "Guide");
assert.deepEqual([draft.status, draft.clearSchedule, draft.published_at], ["approved", true, null]);
assert.match(draft.summary, /Saved as a draft in WordPress/);
assert.match(sites.articleOutcome(sent("draft", null, "custom"), "Guide").summary, /Saved as a draft on your website/);
assert.match(sites.articleOutcome({ ...sent("draft"), created: false }, "Guide").summary, /Updated the draft in WordPress/);
const at = "2026-12-25T10:00:00.000Z";
const live = sites.articleOutcome(sent("publish", at), "Guide");
assert.deepEqual([live.status, live.clearSchedule, live.published_at], ["published", true, at]);
assert.match(live.summary, /Live at https:\/\/example\.com\/\?p=5/);
for (const [status, word] of [["private", /private/], ["pending", /waiting for review/], ["future", /scheduled/]]) {
  const o = sites.articleOutcome(sent(status), "Guide");
  assert.deepEqual([o.status, o.published_at], ["approved", null]);
  assert.match(o.summary, word);
  assert.match(o.summary, /not live/);
}

// --- what was saved in content_items.seo is data, so a broken record counts as none ---
assert.deepEqual(sites.sentPostFrom({ focus_keyword: "k", site_post: record }), record);
for (const seo of [null, {}, { site_post: "x" }, { site_post: { post_id: "5" } }, { site_post: { ...record, kind: "other" } }]) assert.equal(sites.sentPostFrom(seo), null);

console.log("article site checks passed");

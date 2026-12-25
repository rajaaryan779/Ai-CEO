// Run: node lib/connectors/wordpress.check.mjs
import assert from "node:assert/strict";
import * as wp from "./wordpress.ts";

const PASSWORD = "abcd EFGH 1234 ijkl";
const env = { WORDPRESS_URL: "https://example.com/", WORDPRESS_USER: "bot", WORDPRESS_APP_PASSWORD: PASSWORD };
const BASE64 = Buffer.from(`bot:${PASSWORD}`).toString("base64");

// --- settings ---
assert.deepEqual(wp.resolveWordPress({}), { mode: "practice" });
assert.deepEqual(wp.resolveWordPress({ WORDPRESS_URL: " ", WORDPRESS_POST_STATUS: "publish" }), { mode: "practice" });
assert.throws(() => wp.resolveWordPress({ WORDPRESS_URL: env.WORDPRESS_URL }), /WORDPRESS_USER and WORDPRESS_APP_PASSWORD/);
assert.throws(() => wp.resolveWordPress({ ...env, WORDPRESS_USER: "" }), (e) => /WORDPRESS_USER/.test(e.message) && !/APP_PASSWORD/.test(e.message));
for (const url of ["http://example.com", "https://localhost", "https://10.0.0.1", "example.com", "https://a:b@example.com", "https://example.com/?x=1"]) {
  assert.throws(() => wp.resolveWordPress({ ...env, WORDPRESS_URL: url }), /public https/, url);
}
const { config } = wp.resolveWordPress(env);
assert.deepEqual(config, { site: "https://example.com", user: "bot", password: PASSWORD, publish: false });
assert.equal(wp.resolveWordPress({ ...env, WORDPRESS_URL: "https://example.com/blog/" }).config.site, "https://example.com/blog");
assert.equal(wp.resolveWordPress({ ...env, WORDPRESS_POST_STATUS: "publish" }).config.publish, true);

assert.equal(wp.destinationLine({}), "Practice run: no site connected");
assert.equal(wp.destinationLine(env), "Goes to: example.com, as a draft");
assert.equal(wp.destinationLine({ ...env, WORDPRESS_POST_STATUS: "publish" }), "Goes to: example.com, live");
assert.match(wp.destinationLine({ WORDPRESS_USER: "bot" }), /WORDPRESS_URL/);
{ // an update may change a live page at once, so the card must not say "as a draft"
  const record = { site: "https://example.com", post_id: 5, status: "draft", url: "", content_hash: "h", sent_at: "" };
  const line = wp.destinationLine(env, { wordpress: record });
  assert.match(line, /Updates the post already on example\.com/);
  assert.match(line, /if it is live, readers see the change straight away/i);
  assert.ok(!line.includes("as a draft"));
  assert.equal(wp.destinationLine({}, { wordpress: record }), "Practice run: no site connected");
}

// --- requests ---
let seen;
const ok = async (url, init) => ((seen = { url, init }), new Response('{"id":1}', { status: 200 }));
assert.deepEqual(await wp.wpRequest(config, "GET", "/posts/1", undefined, ok), { id: 1 });
assert.equal(seen.url, "https://example.com/wp-json/wp/v2/posts/1");
assert.equal(seen.init.redirect, "manual");
assert.equal(seen.init.headers.Authorization, `Basic ${BASE64}`);

const failure = async (impl) => {
  const err = await wp.wpRequest(config, "POST", "/posts", {}, impl).then(() => assert.fail("should have failed"), (e) => e);
  assert.ok(err instanceof wp.WordPressError, String(err));
  assert.ok(!err.message.includes(PASSWORD) && !err.message.includes(BASE64), "the login leaked into an error");
  return err;
};
const echo = `{"message":"${PASSWORD} ${BASE64}"}`;
const kinds = { 301: "blocked", 400: "other", 401: "login", 403: "permission", 404: "missing", 500: "noReply", 504: "noReply" };
for (const [status, kind] of Object.entries(kinds)) {
  const err = await failure(async () => new Response(echo, { status: Number(status) }));
  assert.equal(err.kind, kind, status);
}
assert.equal((await failure(async () => { throw new DOMException(echo, "TimeoutError"); })).kind, "noReply");
assert.equal((await failure(async () => { throw new TypeError(`fetch failed ${echo}`); })).kind, "noReply");
// A security plugin's HTML page with status 200. The post may have been saved, so it counts as no clear reply.
assert.equal((await failure(async () => new Response(`<html>${PASSWORD}</html>`))).kind, "noReply");

// --- sending ---
// A small WordPress in memory. `hook` can answer or fail a request before or after it is handled.
function site({ role = "editor", hook = () => undefined } = {}) {
  const posts = new Map();
  const calls = [];
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const view = (p) => ({ ...p, title: { raw: p.title }, content: { raw: p.content } });
  const taken = (slug) => [...posts.values()].some((p) => p.slug === slug);
  const handle = (method, url, body, auth) => {
    const path = url.pathname.replace("/wp-json/wp/v2", "");
    const loggedIn = auth === `Basic ${BASE64}`;
    if (path === "/users/me") {
      if (!loggedIn) return reply({ code: "rest_not_logged_in" }, 401);
      const caps = role === "editor" ? { edit_others_posts: true, unfiltered_html: true } : {};
      return reply({ id: 1, capabilities: { publish_posts: true, ...caps } });
    }
    if (!loggedIn) return reply({ code: "rest_invalid_param" }, 400); // as the real one answers
    if (typeof body?.title === "string") body.title = body.title.trim(); // the real one trims titles
    if (method === "GET" && path === "/posts" && url.searchParams.has("search")) {
      return reply([...posts.values()].filter((p) => p.content.includes(url.searchParams.get("search")) && p.status !== "trash").map(view));
    }
    if (method === "GET" && path === "/posts") {
      return reply([...posts.values()].filter((p) => p.slug === url.searchParams.get("slug") && p.status !== "trash").map(view));
    }
    if (method === "POST" && path === "/posts") {
      const id = posts.size + 10;
      const slug = taken(body.slug) ? `${body.slug}-2` : body.slug;
      posts.set(id, { id, status: body.status, slug, title: body.title, content: body.content, link: `https://example.com/?p=${id}`, date_gmt: "2026-12-25T10:00:00" });
      return reply(view(posts.get(id)), 201);
    }
    const post = posts.get(Number(path.split("/")[2]));
    if (!post) return reply({ code: "rest_post_invalid_id" }, 404);
    if (method === "POST") Object.assign(post, body);
    return reply(view(post));
  };
  const impl = async (input, init) => {
    const url = new URL(input);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const call = { method: init.method, path: url.pathname.replace("/wp-json/wp/v2", ""), body };
    calls.push(call);
    hook(call, "before");
    const res = handle(init.method, url, body, init.headers.Authorization);
    hook(call, "after");
    return res;
  };
  return { posts, impl, writes: () => calls.filter((c) => c.method === "POST"), calls };
}
const ID = "11111111-2222-3333-4444-555555555555";
const article = { title: 'A & B "guide"', html: "<h2>Hello</h2><p>Text</p>", slug: "a-b-guide", seo_title: "A", meta_description: "d", focus_keyword: "k" };
const live = { ...config, publish: true };
const send = (s, previous = null, o = {}) => wp.sendArticle(o.config ?? config, o.id ?? ID, { ...article, ...o.article }, previous, s.impl);
const drop = () => { throw new TypeError("connection lost"); };

{ // first send, then an update of the same post
  const s = site();
  const first = await send(s);
  assert.equal(first.created, true);
  assert.equal(first.live_at, null);
  assert.equal(first.post.status, "draft");
  assert.equal(first.post.site, "https://example.com");
  assert.equal(s.writes()[0].body.meta.rank_math_focus_keyword, "k");
  const second = await send(s, first.post, { article: { html: "<p>Better</p>" } });
  assert.equal(second.created, false);
  assert.equal(second.post.post_id, first.post.post_id);
  assert.equal(s.posts.size, 1);
  assert.match([...s.posts.values()][0].content, /Better/);
  assert.ok(!("status" in s.writes()[1].body) && !("slug" in s.writes()[1].body));
  // the setting changes to live: our draft goes live
  const third = await send(s, second.post, { config: live });
  assert.equal(third.post.status, "publish");
  assert.equal(third.live_at, "2026-12-25T10:00:00.000Z");
  // and a live post is never pushed back to a draft
  const fourth = await send(s, third.post);
  assert.equal(fourth.post.status, "publish");
  assert.ok(!("status" in s.writes().at(-1).body));
}
{ // straight to live
  const r = await send(site(), null, { config: live });
  assert.equal(r.post.status, "publish");
  assert.ok(r.live_at);
}
{ // wrong login and too few permissions stop before anything is written
  const s = site();
  await assert.rejects(send(s, null, { config: { ...config, password: "nope" } }), /refused the login/);
  const a = site({ role: "author" });
  await assert.rejects(send(a), /Editor role/);
  assert.equal(s.writes().length + a.writes().length, 0);
}
{ // saved, but the reply was lost
  const s = site({ hook: (c, when) => when === "after" && c.method === "POST" && drop() });
  const r = await send(s);
  assert.equal(r.created, true);
  assert.equal(s.posts.size, 1);
}
{ // nothing answers after the save; a later send still leaves one post
  let down = false;
  const s = site({ hook: (c, when) => { if (when === "after" && c.method === "POST") down = true; if (down) drop(); } });
  await assert.rejects(send(s), /may or may not be there/);
  assert.equal(s.posts.size, 1);
  const again = site();
  again.posts.set(10, [...s.posts.values()][0]);
  const r = await send(again);
  assert.equal(r.created, false);
  assert.equal(again.posts.size, 1);
}
{ // the reply was lost and nothing had been saved
  const s = site({ hook: (c, when) => when === "before" && c.method === "POST" && drop() });
  await assert.rejects(send(s), /may or may not be there/);
}
{ // an update whose reply was lost is not mistaken for someone's edit
  let lose = false;
  const s = site({ hook: (c, when) => lose && when === "after" && c.method === "POST" && drop() });
  const first = await send(s);
  lose = true;
  const r = await send(s, first.post, { article: { html: "<p>New</p>" } });
  assert.equal(r.created, false);
  assert.match([...s.posts.values()][0].content, /New/);
}
for (const field of ["title", "content"]) { // someone edited it in WordPress
  const s = site();
  const first = await send(s);
  s.posts.get(first.post.post_id)[field] += " edited";
  await assert.rejects(send(s, first.post), /edited in WordPress/);
  await assert.rejects(send(s, null), /edited in WordPress/, "also when the app lost its record");
  assert.equal(s.writes().length, 1);
}
{ // spaces around a title are not an edit
  const s = site();
  await send(s, null, { article: { title: " Spaced " } });
  const r = await send(s, null, { article: { title: " Spaced " } });
  assert.equal(r.created, false);
}
{ // the address name belongs to another post
  const s = site();
  await send(s);
  await assert.rejects(send(s, null, { id: "99999999-2222-3333-4444-555555555555" }), /already uses/);
  assert.equal(s.posts.size, 1);
}
for (const how of ["trash", "gone"]) {
  const s = site();
  const first = await send(s);
  if (how === "trash") s.posts.get(first.post.post_id).status = "trash";
  else s.posts.delete(first.post.post_id);
  await assert.rejects(send(s, first.post), /deleted in WordPress/);
  assert.equal(s.writes().length, 1);
}
for (const status of ["private", "future", "pending"]) {
  const s = site();
  const first = await send(s);
  s.posts.get(first.post.post_id).status = status;
  const r = await send(s, first.post, { config: live });
  assert.equal(r.post.status, status);
  assert.equal(r.live_at, null);
}
{ // a record from another site is not used here
  const s = site();
  const r = await send(s, { site: "https://old.example.org", post_id: 77, status: "draft", url: "", content_hash: "x", sent_at: "" });
  assert.equal(r.created, true);
}
{ // the app lost its record and a person changed the address name: still the same post
  const s = site();
  await send(s);
  [...s.posts.values()][0].slug = "renamed-by-a-person";
  const r = await send(s);
  assert.equal(r.created, false);
  assert.equal(s.posts.size, 1);
}
{ // the site's address setting changed (www added): still the same post, and it can still be updated
  const s = site();
  const first = await send(s);
  const r = await send(s, { ...first.post, site: "https://www.example.com" }, { article: { html: "<p>New</p>" } });
  assert.equal(r.created, false);
  assert.equal(s.posts.size, 1);
}
{ // the daily limit is asked about only when a new post would be made
  const s = site();
  const full = async () => { throw new Error("limit reached"); };
  await assert.rejects(wp.sendArticle(config, ID, article, null, s.impl, full), /limit reached/);
  assert.equal(s.writes().length, 0);
  const first = await send(s);
  assert.equal((await wp.sendArticle(config, ID, article, first.post, s.impl, full)).created, false);
  assert.equal((await wp.sendArticle(config, ID, article, null, s.impl, full)).created, false);
}
{ // a site whose REST API is off is not a deleted post
  const err = await wp.sendArticle(config, ID, article, null, async () => new Response("{}", { status: 404 })).catch((e) => e);
  assert.equal(err.kind, "missing");
  const s = site();
  const first = await send(s);
  s.posts.clear();
  assert.equal((await send(s, first.post).catch((e) => e)).kind, "deleted");
}
{ // a title with no Latin letters gives an empty address name, which must not match every post
  const s = site();
  await send(s, null, { article: { slug: "" } });
  assert.ok(s.writes()[0].body.slug.includes(ID));
}
{ // JSON that is not a post
  await assert.rejects(send({ impl: async (u) => new Response(u.includes("users/me") ? '{"capabilities":{"edit_others_posts":true,"unfiltered_html":true}}' : '{"ok":true}') }), wp.WordPressError);
}

// --- what the app is told ---
{
  const sent = (status, live_at = null) => ({ post: { site: config.site, post_id: 5, status, url: "https://example.com/?p=5", content_hash: "h", sent_at: "" }, created: true, live_at });
  const practice = wp.articleOutcome(null, "Guide");
  assert.deepEqual([practice.status, practice.clearSchedule, practice.published_at], ["approved", false, null]);
  assert.match(practice.summary, /^Practice run: nothing was sent/);
  const draft = wp.articleOutcome(sent("draft"), "Guide");
  assert.deepEqual([draft.status, draft.clearSchedule, draft.published_at], ["approved", true, null]);
  assert.match(draft.summary, /Saved as a draft in WordPress/);
  assert.match(wp.articleOutcome({ ...sent("draft"), created: false }, "Guide").summary, /Updated the draft in WordPress/);
  const at = "2026-12-25T10:00:00.000Z";
  const liveNow = wp.articleOutcome(sent("publish", at), "Guide");
  assert.deepEqual([liveNow.status, liveNow.clearSchedule, liveNow.published_at], ["published", true, at]);
  assert.match(liveNow.summary, /Live at https:\/\/example\.com\/\?p=5/);
  for (const [status, word] of [["private", /private/], ["pending", /waiting for review/], ["future", /scheduled/]]) {
    const o = wp.articleOutcome(sent(status), "Guide");
    assert.equal(o.status, "approved");
    assert.equal(o.published_at, null);
    assert.match(o.summary, word);
    assert.match(o.summary, /not live/);
  }
}
{ // checking drafts sent earlier
  const s = site();
  const { post } = await send(s);
  assert.deepEqual(await wp.checkSentPost(config, post, s.impl), { status: "draft", url: post.url, live_at: null });
  s.posts.get(post.post_id).status = "publish";
  assert.equal((await wp.checkSentPost(config, post, s.impl)).live_at, "2026-12-25T10:00:00.000Z");
  s.posts.get(post.post_id).status = "trash";
  assert.equal((await wp.checkSentPost(config, post, s.impl)).status, "deleted");
  s.posts.delete(post.post_id);
  assert.equal((await wp.checkSentPost(config, post, s.impl)).status, "deleted");
  assert.equal(s.writes().length, 1, "checking only reads");
  await wp.checkEditor(config, s.impl);
  await assert.rejects(wp.checkEditor({ ...config, password: "nope" }, s.impl), /refused the login/);
}
{ // what was saved in content_items.seo is data, so a broken record counts as none
  const { post } = await send(site());
  assert.deepEqual(wp.sentPostFrom({ focus_keyword: "k", wordpress: post }), post);
  for (const seo of [null, {}, { wordpress: "x" }, { wordpress: { post_id: "5" } }]) assert.equal(wp.sentPostFrom(seo), null);
}

console.log("wordpress checks passed");

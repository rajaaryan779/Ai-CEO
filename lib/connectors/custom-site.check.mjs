// Run: node lib/connectors/custom-site.check.mjs
// Talks to the real receiver from docs/custom-website, so the two can't drift apart.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as custom from "./custom-site.ts";
import { SiteError } from "./article-types.ts";
import { createReceiver } from "../../docs/custom-website/receiver.mjs";
import { fileStore } from "../../docs/custom-website/file-store.mjs";

const SECRET = "s3cret-".repeat(6);
const env = { BLOG_SITE_URL: "https://example.com/api/ai-ceo", BLOG_SITE_SECRET: SECRET };

// --- settings ---
assert.equal(custom.resolveCustomSite({}), null);
assert.equal(custom.resolveCustomSite({ BLOG_SITE_POST_STATUS: "publish" }), null);
assert.throws(() => custom.resolveCustomSite({ BLOG_SITE_URL: env.BLOG_SITE_URL }), /half set up.*BLOG_SITE_SECRET/);
assert.throws(() => custom.resolveCustomSite({ BLOG_SITE_SECRET: SECRET }), /BLOG_SITE_URL/);
assert.throws(() => custom.resolveCustomSite({ ...env, BLOG_SITE_SECRET: "short" }), (e) => /32/.test(e.message) && !e.message.includes("short"));
for (const url of ["http://example.com/x", "https://10.0.0.1/x", "https://a:b@example.com/x", "example.com", "http://localhost.example.com/x"]) {
  assert.throws(() => custom.resolveCustomSite({ ...env, BLOG_SITE_URL: url }), /BLOG_SITE_URL must/, url);
}
assert.equal(custom.resolveCustomSite({ ...env, BLOG_SITE_URL: "http://localhost:3001/api/ai-ceo" }).url, "http://localhost:3001/api/ai-ceo");
const config = custom.resolveCustomSite(env);
assert.deepEqual(config, { url: env.BLOG_SITE_URL, site: "https://example.com", secret: SECRET, publish: false });
const live = { ...config, publish: true };

// --- sending ---
const folder = await mkdtemp(join(tmpdir(), "aiceo-"));
let n = 0;
function site({ hook = () => undefined } = {}) {
  const store = fileStore({ folder: join(folder, String(n++)), site: "https://example.com" });
  const receive = createReceiver({ secret: SECRET, store });
  const calls = [];
  const impl = async (url, init) => {
    const call = JSON.parse(init.body);
    calls.push(call);
    hook(call, "before");
    const res = await receive(new Request(url, init));
    hook(call, "after");
    return res;
  };
  return { store, impl, calls, writes: () => calls.filter((c) => c.action === "save") };
}
const ID = "11111111-2222-3333-4444-555555555555";
const OTHER = "99999999-2222-3333-4444-555555555555";
const article = { title: 'A & B "guide"', html: "<h2>Hello</h2><p>Text</p>", slug: "a-b-guide", seo_title: "A", meta_description: "d", focus_keyword: "k" };
const send = (s, previous = null, o = {}) =>
  custom.sendToCustomSite(o.config ?? config, o.id ?? ID, { ...article, ...o.article }, previous, s.impl, o.beforeCreate);
const drop = () => { throw new TypeError(`lost ${SECRET}`); };

{ // draft, update, live, and never back to draft
  const s = site();
  const first = await send(s);
  assert.equal(first.created, true);
  assert.equal(first.live_at, null);
  assert.deepEqual([first.post.kind, first.post.status, first.post.url, first.post.site], ["custom", "draft", "https://example.com/blog/a-b-guide", "https://example.com"]);
  const second = await send(s, first.post, { article: { html: "<p>Better</p>", slug: "new-slug" } });
  assert.equal(second.created, false);
  assert.equal((await s.store.all()).length, 1);
  assert.deepEqual([(await s.store.get(ID)).html, (await s.store.get(ID)).slug], ["<p>Better</p>", "a-b-guide"]);
  const third = await send(s, second.post, { config: live });
  assert.equal(third.post.status, "publish");
  assert.ok(third.live_at);
  const fourth = await send(s, third.post);
  assert.equal(fourth.post.status, "publish");
  assert.equal(fourth.live_at, third.live_at, "the publish date stays");
}
{ // two sends at once, and a send after the app lost its record, still leave one article
  const s = site();
  await Promise.allSettled([send(s), send(s)]);
  assert.equal((await send(s)).created, false);
  assert.equal((await s.store.all()).length, 1);
}
for (const field of ["title", "html"]) { // someone edited it on the site
  const s = site();
  const first = await send(s);
  const post = await s.store.get(ID);
  await s.store.save({ ...post, [field]: `${post[field]} edited` });
  await assert.rejects(send(s, first.post), /edited on your website/);
  await assert.rejects(send(s), /edited on your website/);
  assert.equal(s.writes().length, 1);
}
{ // deleted on the site
  const s = site();
  const first = await send(s);
  await s.store.save({ ...(await s.store.get(ID)), status: "deleted" });
  assert.equal((await send(s, first.post).catch((e) => e)).kind, "deleted");
  assert.equal((await send(site(), first.post).catch((e) => e)).kind, "deleted");
}
{ // the address name belongs to another article
  const s = site();
  await send(s);
  await assert.rejects(send(s, null, { id: OTHER }), /already uses the address name "a-b-guide"/);
  assert.equal((await s.store.all()).length, 1);
}
{ // lost replies
  const s = site({ hook: (c, when) => c.action === "save" && when === "after" && drop() });
  assert.equal((await send(s)).created, true);
  const never = site({ hook: (c, when) => c.action === "save" && when === "before" && drop() });
  await assert.rejects(send(never), (e) => /may or may not be there/.test(e.message) && !e.message.includes(SECRET));
}
{ // the daily limit counts new articles only
  const s = site();
  const beforeCreate = async () => { throw new Error("limit reached"); };
  await assert.rejects(send(s, null, { beforeCreate }), /limit reached/);
  assert.equal(s.writes().length, 0);
  const first = await send(s);
  assert.equal((await send(s, first.post, { beforeCreate })).created, false);
}
{ // no Latin letters in the title
  const s = site();
  await send(s, null, { article: { slug: "" } });
  assert.equal((await s.store.get(ID)).slug, `article-${ID}`);
}
{ // wrong secret
  await assert.rejects(send(site(), null, { config: { ...config, secret: "x".repeat(40) } }), /refused the signature/);
}
// --- unclear replies ---
const answer = (body, status = 200) => ({ impl: async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }) });
const kinds = { 301: "blocked", 400: "other", 401: "login", 403: "permission", 404: "missing", 405: "missing", 413: "other", 500: "noReply" };
for (const [status, kind] of Object.entries(kinds)) {
  const err = await send(answer(`"${SECRET}"`, Number(status))).catch((e) => e);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.kind, kind, status);
  assert.ok(!err.message.includes(SECRET));
}
for (const bad of ["<html>", {}, { ok: true }, { post: { id: OTHER, status: "draft", url: "", title: "x", html: "x" } }, { post: { id: ID, status: "published", url: "javascript:alert(1)", title: "x", html: "x" } }]) {
  assert.equal((await send(answer(bad)).catch((e) => e)).kind, "noReply", JSON.stringify(bad));
}
// --- checking later ---
{
  const s = site();
  const { post } = await send(s);
  assert.deepEqual(await custom.checkOnCustomSite(config, post, s.impl), { status: "draft", url: post.url, live_at: null });
  await s.store.save({ ...(await s.store.get(ID)), status: "published", published_at: "2026-12-25T10:00:00.000Z" });
  assert.equal((await custom.checkOnCustomSite(config, post, s.impl)).live_at, "2026-12-25T10:00:00.000Z");
  assert.equal((await custom.checkOnCustomSite(config, post, site().impl)).status, "deleted");
}
// --- the receiver itself refuses anything not signed by us ---
{
  const s = site();
  const receive = createReceiver({ secret: SECRET, store: s.store });
  const body = JSON.stringify({ action: "save", id: ID, status: "published", article });
  const post = (headers, b = body) => receive(new Request("https://example.com/x", { method: "POST", body: b, headers }));
  const now = Math.floor(Date.now() / 1000);
  const good = custom.signedHeaders(SECRET, body, now);
  assert.equal((await post({})).status, 401);
  assert.equal((await post(good, body.replace("Hello", "Hacked"))).status, 401);
  assert.equal((await post(custom.signedHeaders(SECRET, body, now - 600))).status, 401, "an old message can't be replayed");
  assert.equal((await post({ ...good, "X-AiCEO-Timestamp": String(now + 1) })).status, 401);
  assert.equal((await s.store.all()).length, 0);
  assert.equal((await post(good)).status, 200);
  const escape = JSON.stringify({ action: "save", id: "../../etc/x", article });
  assert.equal((await post(custom.signedHeaders(SECRET, escape, now), escape)).status, 400);
  assert.throws(() => createReceiver({ secret: "short", store: s.store }), /32/);
}
await rm(folder, { recursive: true });
console.log("custom site checks passed");

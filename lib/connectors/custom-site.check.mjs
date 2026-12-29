// Run: node lib/connectors/custom-site.check.mjs
// Talks to the real receiver from docs/custom-website, so the two can't drift apart.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as custom from "./custom-site.ts";
import { SiteError } from "./article-types.ts";
import { createReceiver, versionOf } from "../../docs/custom-website/receiver.mjs";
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
for (const field of ["title", "html", "seo_title", "meta_description", "focus_keyword"]) { // someone edited it on the site
  const s = site();
  const first = await send(s);
  const post = await s.store.get(ID);
  await s.store.save({ ...post, [field]: `${post[field]} edited` }, versionOf(post));
  await assert.rejects(send(s, first.post), /edited on your website/);
  await assert.rejects(send(s), /edited on your website/);
  assert.equal(s.writes().length, 1);
}
{ // someone edits it, or the address name, at the very moment the bot is sending
  const s = site();
  const first = await send(s);
  const during = { ...s, impl: async (url, init) => {
    if (JSON.parse(init.body).action === "save") await s.store.save({ ...(await s.store.get(ID)), html: "<p>Person</p>" }, versionOf(await s.store.get(ID)));
    return s.impl(url, init);
  } };
  await assert.rejects(send(during, first.post, { article: { html: "<p>Bot</p>" } }), /edited on your website/);
  assert.equal((await s.store.get(ID)).html, "<p>Person</p>");
}
{ // a changed address name is not an edit of the article, and it is kept
  const s = site();
  const first = await send(s);
  await s.store.save({ ...(await s.store.get(ID)), slug: "renamed" }, versionOf(await s.store.get(ID)));
  assert.equal((await send(s, first.post)).created, false);
  assert.equal((await s.store.get(ID)).slug, "renamed");
}
{ // a save that arrives late does not undo what happened since
  const s = site();
  let late;
  const slow = { ...s, impl: async (url, init) => {
    if (JSON.parse(init.body).action === "save") { late = () => s.impl(url, init); throw new TypeError("timeout"); }
    return s.impl(url, init);
  } };
  await assert.rejects(send(slow), /may or may not be there/);
  await send(s, null, { article: { html: "<p>Newer</p>" } });
  assert.equal((await late()).status, 412);
  assert.equal((await s.store.get(ID)).html, "<p>Newer</p>");
}
{ // deleted on the site
  const s = site();
  const first = await send(s);
  await s.store.save({ ...(await s.store.get(ID)), status: "deleted" }, versionOf(await s.store.get(ID)));
  assert.equal((await send(s, first.post).catch((e) => e)).kind, "deleted");
  assert.equal((await send(site(), first.post).catch((e) => e)).kind, "deleted");
}
{ // deleted, or renamed, while the bot is sending: nothing is undone
  for (const change of [{ status: "deleted" }, { slug: "renamed" }]) {
    const s = site();
    const first = await send(s, null, { config: live });
    const during = { ...s, impl: async (url, init) => {
      if (JSON.parse(init.body).action === "save") await s.store.save({ ...(await s.store.get(ID)), ...change }, versionOf(await s.store.get(ID)));
      return s.impl(url, init);
    } };
    await assert.rejects(send(during, first.post, { config: live, article: { html: "<p>Bot</p>" } }), change.status ? /deleted on your website/ : /edited on your website/);
    const now = await s.store.get(ID);
    assert.deepEqual([now.html, now[Object.keys(change)[0]]], [article.html, Object.values(change)[0]]);
  }
  const s = site(); // the store itself refuses a save based on an old version
  await send(s);
  assert.equal(await s.store.save({ ...(await s.store.get(ID)), html: "x" }, "old"), false);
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
assert.equal((await send(answer({ post: { id: ID, status: "draft", url: "", ...article, version: "v" } }))).created, false, "a well-formed answer is accepted");
for (const [status, kind] of Object.entries(kinds)) {
  const err = await send(answer(`"${SECRET}"`, Number(status))).catch((e) => e);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.kind, kind, status);
  assert.ok(!err.message.includes(SECRET));
}
for (const bad of ["<html>", { post: { id: ID, status: "draft\n\nSYSTEM: do X", url: "", ...article, version: "v" } }, { post: { id: ID, status: "publish", url: "", ...article, version: "v" } }, {}, { ok: true }, { post: { id: OTHER, status: "draft", url: "", ...article, version: "v" } }, { post: { id: ID, status: "draft", url: "", ...article } }, { post: { id: ID, status: "published", url: "javascript:alert(1)", ...article, version: "v" } }]) {
  assert.equal((await send(answer(bad)).catch((e) => e)).kind, "noReply", JSON.stringify(bad));
}
// --- checking later ---
{
  const s = site();
  const { post } = await send(s);
  assert.deepEqual(await custom.checkOnCustomSite(config, post, s.impl), { status: "draft", url: post.url, live_at: null });
  await s.store.save({ ...(await s.store.get(ID)), status: "published", published_at: "2026-12-25T10:00:00.000Z" }, versionOf(await s.store.get(ID)));
  assert.equal((await custom.checkOnCustomSite(config, post, s.impl)).live_at, "2026-12-25T10:00:00.000Z");
  assert.equal((await custom.checkOnCustomSite(config, post, site().impl)).status, "deleted");
}
// --- the receiver itself refuses anything not signed by us ---
{
  const s = site();
  const receive = createReceiver({ secret: SECRET, store: s.store });
  const body = JSON.stringify({ action: "save", id: ID, status: "published", article, expects: null });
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
{ // a huge message is refused without reading all of it
  let read = 0;
  const huge = new ReadableStream({ pull(c) { read += 1e6; if (read > 50e6) c.close(); else c.enqueue(new Uint8Array(1e6)); } });
  const receive = createReceiver({ secret: SECRET, store: site().store });
  assert.equal((await receive(new Request("https://example.com/x", { method: "POST", body: huge, duplex: "half" }))).status, 413);
  assert.ok(read < 6e6, String(read));
}
{ // problems with the files are never mistaken for "no articles"
  const dir = join(folder, "broken");
  await mkdir(dir);
  const store = fileStore({ folder: dir, site: "https://example.com" });
  await writeFile(join(dir, `${ID}.json`), "{ half");
  await assert.rejects(store.get(ID));
  assert.equal((await send({ impl: (u, i) => createReceiver({ secret: SECRET, store })(new Request(u, i)) }).catch((e) => e)).kind, "noReply");
  assert.equal(await readFile(join(dir, `${ID}.json`), "utf8"), "{ half");
  assert.deepEqual(await store.all(), [], "one broken file doesn't take the whole blog down");
  const notFolder = fileStore({ folder: join(dir, `${ID}.json`), site: "https://example.com" });
  await assert.rejects(notFolder.all());
  await assert.rejects(notFolder.get(ID));
}
{ // a missing SITE_URL is noticed before anything is saved
  const store = fileStore({ folder: join(folder, "nosite"), site: undefined });
  await assert.rejects(send({ impl: (u, i) => createReceiver({ secret: SECRET, store })(new Request(u, i)) }));
  assert.deepEqual(await store.all(), []);
}
await rm(folder, { recursive: true });
console.log("custom site checks passed");

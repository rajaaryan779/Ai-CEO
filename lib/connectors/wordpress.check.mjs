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

console.log("wordpress checks passed");

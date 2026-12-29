// Every real route and page, tried by each kind of visitor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { gate } from "../lib/auth/gate.ts";
import { guarded } from "../lib/auth/guard.ts";
import { SESSION_COOKIE, signSession } from "../lib/auth/session.ts";
import { apiRoutes, pages } from "./routes.mjs";

const SECRET = "s".repeat(40);
const env = { SESSION_SECRET: SECRET, ALLOWED_EMAILS: "founder@rivah.test, mate@rivah.test" };
const host = "rivah.netlify.app";
const good = `${SESSION_COOKIE}=${signSession("founder@rivah.test", SECRET)}`;
const same = { host, origin: `https://${host}`, fetchSite: "same-origin" };

const visitors = {
  "no cookie": undefined,
  "made-up cookie": `${SESSION_COOKIE}=abc.def`,
  "cookie signed with another key": `${SESSION_COOKIE}=${signSession("founder@rivah.test", "x".repeat(40))}`,
  "expired cookie": `${SESSION_COOKIE}=${signSession("founder@rivah.test", SECRET, Date.now() - 1000, 10)}`,
  "removed teammate": `${SESSION_COOKIE}=${signSession("gone@rivah.test", SECRET)}`,
};

const PUBLIC = ["app/api/auth/login/route.ts", "app/api/unsubscribe/route.ts", "app/api/ingest/kpis/route.ts"];

test("the route list is read from disk", () => {
  assert.ok(apiRoutes.length >= 50, `${apiRoutes.length} API routes`);
  assert.ok(pages.length >= 15, `${pages.length} pages`);
  for (const r of apiRoutes) assert.ok(r.methods.length, `${r.file} exports no handler`);
});

for (const route of apiRoutes.filter((r) => !PUBLIC.includes(r.file))) {
  for (const method of route.methods) {
    const req = { pathname: route.path, method, ...same };
    for (const [who, cookie] of Object.entries(visitors)) {
      test(`${method} ${route.path}: ${who} is refused`, () => assert.equal(gate({ ...req, cookie }, env), "unauthorized"));
    }
    test(`${method} ${route.path}: nobody gets in before sign-in is set up`, () => assert.equal(gate({ ...req, cookie: good }, {}), "unconfigured"));
    if (method !== "GET") {
      test(`${method} ${route.path}: another website cannot use a signed-in browser`, () =>
        assert.equal(gate({ ...req, cookie: good, origin: "https://evil.example", fetchSite: "cross-site" }, env), "forbidden"));
    }
  }
}

for (const page of pages.filter((p) => p.path !== "/login")) {
  for (const [who, cookie] of Object.entries(visitors)) {
    test(`page ${page.path}: ${who} is sent to sign in`, () => assert.equal(gate({ pathname: page.path, method: "GET", cookie, host }, env), "login"));
  }
  test(`page ${page.path}: a signed-in founder gets in`, () => assert.equal(gate({ pathname: page.path, method: "GET", cookie: good, host }, env), "allow"));
  test(`page ${page.path}: checks the session itself too`, () => assert.match(page.source, /await requirePageSession\(\);/));
}

// The guard on the route itself, in case the proxy is ever skipped.
for (const route of apiRoutes.filter((r) => !["app/api/unsubscribe/route.ts", "app/api/ingest/kpis/route.ts"].includes(r.file))) {
  test(`${route.file}: every handler is guarded`, () => {
    for (const method of route.methods) assert.match(route.source, new RegExp(`^export const ${method} = guarded\\(`, "m"));
    assert.doesNotMatch(route.source, /^export (async )?function (GET|POST|PUT|PATCH|DELETE)\b/m);
  });
}

test("guarded() runs the handler for a signed-in teammate only", async () => {
  Object.assign(process.env, env);
  let runs = 0;
  const handler = guarded(async () => (runs++, new Response("ok")));
  const url = `https://${host}/api/company`;
  const headers = { host, origin: `https://${host}`, cookie: `${SESSION_COOKIE}=${signSession("mate@rivah.test", SECRET)}` };
  assert.equal((await handler(new Request(url, { method: "POST" }))).status, 401);
  assert.equal(runs, 0);
  assert.equal((await handler(new Request(url, { method: "POST", headers }))).status, 200);
  assert.equal((await handler(new Request(url, { method: "POST", headers: { ...headers, origin: "https://evil.example" } }))).status, 403);
  assert.equal(runs, 1);
  delete process.env.SESSION_SECRET;
  assert.equal((await handler(new Request(url, { method: "POST", headers }))).status, 503);
});

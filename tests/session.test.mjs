import assert from "node:assert/strict";
import { test } from "node:test";
import { gate, isPublicPath, sameOrigin } from "../lib/auth/gate.ts";
import { securityHeaders } from "../lib/auth/headers.ts";
import { createLimiter } from "../lib/auth/rate-limit.ts";
import { allowedEmails, authConfigured, isAllowedEmail, readCookie, sessionCookie, signSession, verifySession } from "../lib/auth/session.ts";

const SECRET = "k".repeat(32);
const env = { SESSION_SECRET: SECRET, ALLOWED_EMAILS: "A@x.io;b@x.io c@x.io" };
const token = signSession("a@x.io", SECRET, 1000, 5000);

test("a fresh session names its owner", () => assert.equal(verifySession(token, env, 2000), "a@x.io"));
test("a session ends at its expiry", () => assert.equal(verifySession(token, env, 6000), null));

const [payload, signature] = token.split(".");
const forged = Buffer.from(JSON.stringify({ e: "b@x.io", x: 9e15 })).toString("base64url");
for (const [name, value] of Object.entries({
  empty: "",
  "no dot": payload,
  "three parts": `${token}.x`,
  "missing signature": `${payload}.`,
  "missing payload": `.${signature}`,
  "swapped payload": `${forged}.${signature}`,
  "short signature": `${payload}.${signature.slice(0, -4)}`,
  "extra characters": `${token}AA`,
  "very long": "a".repeat(5000),
  "not a string": 42,
  undefined: undefined,
})) {
  test(`rejects a session that is ${name}`, () => assert.equal(verifySession(value, env, 2000), null));
}

for (const [name, bad] of Object.entries({
  "no secret": { ALLOWED_EMAILS: "a@x.io" },
  "short secret": { SESSION_SECRET: "short", ALLOWED_EMAILS: "a@x.io" },
  "no allowed emails": { SESSION_SECRET: SECRET },
  "only junk in the list": { SESSION_SECRET: SECRET, ALLOWED_EMAILS: "everyone, *" },
})) {
  test(`fails closed with ${name}`, () => {
    assert.equal(authConfigured(bad), false);
    assert.equal(verifySession(token, bad, 2000), null);
  });
}

test("the allowlist ignores case and separators", () => assert.deepEqual([...allowedEmails(env)], ["a@x.io", "b@x.io", "c@x.io"]));
for (const email of ["a@x.io", "A@X.IO", " b@x.io "]) test(`allows ${JSON.stringify(email)}`, () => assert.ok(isAllowedEmail(email, env)));
for (const email of ["d@x.io", "a@x.io.evil.com", "a@x", "", null, undefined, ["a@x.io"]]) {
  test(`refuses ${JSON.stringify(email) ?? "undefined"}`, () => assert.equal(isAllowedEmail(email, env), false));
}

test("signing needs a long secret", () => assert.throws(() => signSession("a@x.io", "short")));
test("the cookie is hidden from scripts and other sites", () => {
  const c = sessionCookie("v", true);
  for (const part of ["HttpOnly", "SameSite=Lax", "Secure", "Path=/", "Max-Age=604800"]) assert.ok(c.includes(part), part);
});
test("no Secure flag over plain local http", () => assert.ok(!sessionCookie("v", false).includes("Secure")));
test("reads the right cookie among several", () => assert.equal(readCookie("x=1; aiceo_session=abc.def; y=2", "aiceo_session"), "abc.def"));
test("does not match a longer cookie name", () => assert.equal(readCookie("xaiceo_session=1", "aiceo_session"), undefined));

const site = { host: "app.test" };
for (const [name, req, ok] of [
  ["same origin", { origin: "https://app.test" }, true],
  ["local http", { origin: "http://app.test" }, true],
  ["upper case host", { origin: "https://APP.test" }, true],
  ["another site", { origin: "https://evil.test" }, false],
  ["look-alike suffix", { origin: "https://app.test.evil.test" }, false],
  ["subdomain", { origin: "https://x.app.test" }, false],
  ["other port", { origin: "https://app.test:444" }, false],
  ["null origin", { origin: "null" }, false],
  ["no origin", {}, false],
  ["cross-site fetch", { origin: "https://app.test", fetchSite: "cross-site" }, false],
  ["same-site fetch", { origin: "https://app.test", fetchSite: "same-site" }, false],
  ["odd scheme", { origin: "ftp://app.test" }, false],
]) {
  test(`origin check: ${name}`, () => assert.equal(sameOrigin({ ...site, ...req }), ok));
}

const none = {};
for (const [path, method, e, open] of [
  ["/login", "GET", none, true],
  ["/login/", "GET", none, true],
  ["/login", "POST", none, false],
  ["/login/x", "GET", none, false],
  ["/LOGIN", "GET", none, false],
  ["/api/auth/login", "POST", none, true],
  ["/api/auth/login", "GET", none, false],
  ["/api/auth/logout", "POST", none, false],
  ["/api/unsubscribe", "GET", none, false],
  ["/api/unsubscribe", "GET", { UNSUBSCRIBE_SECRET: "u" }, true],
  ["/api/unsubscribe", "POST", { UNSUBSCRIBE_SECRET: "u" }, true],
  ["/api/unsubscribe", "DELETE", { UNSUBSCRIBE_SECRET: "u" }, false],
  ["/api/ingest/kpis", "POST", none, false],
  ["/api/ingest/kpis", "POST", { INGEST_TOKEN: "t" }, true],
  ["/api/ingest/kpis", "GET", { INGEST_TOKEN: "t" }, false],
  ["/api/ingest/kpis/x", "POST", { INGEST_TOKEN: "t" }, false],
  ["/api/company", "GET", none, false],
  ["/", "GET", none, false],
]) {
  test(`${method} ${path} with ${Object.keys(e)[0] ?? "no secrets"} is ${open ? "public" : "private"}`, () => assert.equal(isPublicPath(path, method, e), open));
}

test("another website cannot sign a visitor in", () =>
  assert.equal(gate({ pathname: "/api/auth/login", method: "POST", host: "app.test", origin: "https://evil.test" }, env), "forbidden"));
test("a signed-out form post is refused, not redirected", () => assert.equal(gate({ pathname: "/", method: "POST" }, env), "unauthorized"));

test("limits repeated tries and recovers", () => {
  const allow = createLimiter(3, 1000);
  assert.deepEqual([allow("a", 0), allow("a", 1), allow("a", 2), allow("a", 3), allow("b", 3), allow("a", 1500)], [true, true, true, false, true, true]);
});

const headers = Object.fromEntries(securityHeaders(true).map((h) => [h.key, h.value]));
for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "connect-src 'self'"]) {
  test(`content policy has ${directive}`, () => assert.ok(headers["Content-Security-Policy"].split("; ").includes(directive)));
}
test("production allows no eval", () => assert.ok(!headers["Content-Security-Policy"].includes("unsafe-eval")));
for (const [key, value] of [["X-Frame-Options", "DENY"], ["X-Content-Type-Options", "nosniff"], ["Referrer-Policy", "strict-origin-when-cross-origin"]]) {
  test(`sends ${key}`, () => assert.equal(headers[key], value));
}
test("HTTPS is required in production only", () => {
  assert.ok(headers["Strict-Transport-Security"]);
  assert.ok(!securityHeaders(false).some((h) => h.key === "Strict-Transport-Security"));
});

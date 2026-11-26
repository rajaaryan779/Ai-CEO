// Run: node lib/connectors/unsubscribe.check.mjs
import assert from "node:assert/strict";
import { newsletterRecipients, signUnsubscribe, verifyUnsubscribe } from "./unsubscribe.ts";
import { escapeLittle } from "./linkedin.ts";

const biz = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const token = signUnsubscribe(biz, " Ana@Example.com ", "s3cret");
assert.deepEqual(verifyUnsubscribe(token, "s3cret"), { businessId: biz, email: "ana@example.com" });
assert.equal(verifyUnsubscribe(token, "other-secret"), null);
assert.equal(verifyUnsubscribe(token, ""), null);
// a swapped payload (someone else's email) with the old signature fails
const forged = `${Buffer.from(`${biz}:bob@example.com`).toString("base64url")}.${token.split(".")[1]}`;
assert.equal(verifyUnsubscribe(forged, "s3cret"), null);
assert.equal(verifyUnsubscribe("garbage", "s3cret"), null);
assert.equal(verifyUnsubscribe(`${token}x`, "s3cret"), null);

const subs = [
  { email: "ana@example.com", consented_at: "2026-11-01T00:00:00Z" },
  { email: "BOB@example.com", consented_at: "2026-11-01T00:00:00Z" },
  { email: "cy@example.com", consented_at: null },
  { email: "Ana@Example.com", consented_at: "2026-11-02T00:00:00Z" },
];
assert.deepEqual(
  newsletterRecipients(subs, [{ email: "bob@EXAMPLE.com" }]).map((s) => s.email),
  ["ana@example.com"],
);
assert.equal(newsletterRecipients(subs, []).length, 2);

assert.equal(escapeLittle("Hi @team (v2) #launch * 50% off_now"), "Hi \\@team \\(v2\\) \\#launch \\* 50% off\\_now");

console.log("unsubscribe checks passed");

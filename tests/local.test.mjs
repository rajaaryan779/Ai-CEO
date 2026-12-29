// `npm run dev` without sign-in settings stays usable; everything else stays closed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { gate, gateRequest } from "../lib/auth/gate.ts";
import { localOpen } from "../lib/auth/session.ts";
import { triedAtPlannedTime } from "../lib/marketing/due-rules.ts";
import { parseJob } from "../lib/jobs/types.ts";
import { monitorDue } from "../lib/jobs/due.ts";

const dev = { NODE_ENV: "development" };
const local = { pathname: "/api/company", method: "GET", localHost: "localhost:3000", host: "localhost:3000" };

test("a development copy with no sign-in settings is open on this computer", () => {
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "localhost"]) assert.equal(localOpen(dev, host), true, host);
  assert.equal(gate(local, dev), "allow");
  assert.equal(gate({ ...local, method: "POST", origin: "http://localhost:3000", fetchSite: "same-origin" }, dev), "allow");
  assert.equal(gate({ ...local, method: "POST" }, dev), "allow"); // a script, not a browser
});

test("it stays closed for another address, a build, a host or half-set sign-in", () => {
  for (const host of ["192.168.1.5:3000", "evil.example", "localhost.evil.example", "", null]) assert.equal(localOpen(dev, host), false, String(host));
  for (const env of [
    {}, { NODE_ENV: "production" }, { ...dev, NETLIFY: "true" }, { ...dev, SITE_ID: "x" }, { ...dev, AWS_LAMBDA_FUNCTION_NAME: "f" },
    { ...dev, SESSION_SECRET: "short" }, { ...dev, ALLOWED_EMAILS: "a@rivah.test" },
  ]) assert.equal(gate(local, env), "unconfigured", JSON.stringify(env));
});

test("another website cannot write to the open development copy", () => {
  assert.equal(gate({ ...local, method: "POST", origin: "https://evil.example", fetchSite: "cross-site" }, dev), "forbidden");
});

test("a forwarded host header cannot make a rebound page look local", () => {
  const rebound = new Request("http://evil.example:3000/api/company", { headers: { host: "evil.example:3000", "x-forwarded-host": "localhost:3000" } });
  assert.equal(gateRequest(rebound, dev), "unconfigured");
});

test("the scheduler tries a post once for each planned time", () => {
  const at = "2026-12-29T10:00:00Z";
  assert.equal(triedAtPlannedTime([], at), false);
  assert.equal(triedAtPlannedTime([{ created_at: "2026-12-29T10:05:00Z", payload: { dry_run: true } }], at), true);
  assert.equal(triedAtPlannedTime([{ created_at: "2026-12-29T09:00:00Z", payload: { dry_run: true } }], at), false); // before the planned time
  assert.equal(triedAtPlannedTime([{ created_at: "2026-12-29T10:05:00Z", payload: { refused: "daily limit" } }], at), false);
});

test("the new background jobs accept only their own shape", () => {
  const id = "3f2b8c1e-0000-4000-8000-000000000000";
  for (const job of [
    { kind: "chosenTool", taskId: id, tool: "audit_technical_seo", params: {} },
    { kind: "taskEnded", taskId: id },
    { kind: "ceoReview", objectiveId: id, note: "go on" },
    { kind: "monitor", businessId: id, trigger: "manual" },
  ]) assert.deepEqual(parseJob(job), job);
  for (const job of [
    { kind: "chosenTool", taskId: id, tool: "../x", params: {} },
    { kind: "chosenTool", taskId: id, tool: "audit", params: [] },
    { kind: "ceoReview", objectiveId: id, note: "x".repeat(2001) },
    { kind: "monitor", businessId: id, trigger: "hourly" },
  ]) assert.equal(parseJob(job), null);
});

test("monitoring runs once a day while it is switched on", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  assert.equal(monitorDue(false, null, now), false);
  assert.equal(monitorDue(true, null, now), true);
  assert.equal(monitorDue(true, "2026-12-28T12:00:00Z", now), true);
  assert.equal(monitorDue(true, "2026-12-29T00:00:00Z", now), false);
});

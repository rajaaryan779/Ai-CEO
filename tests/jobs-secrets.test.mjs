import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateCostUsd } from "../lib/agents/pricing.ts";
import { signUnsubscribe, verifyUnsubscribe } from "../lib/connectors/unsubscribe.ts";
import { campaignStep } from "../lib/jobs/due.ts";
import { bearerMatches, isServerless } from "../lib/jobs/secret.ts";
import { parseJob } from "../lib/jobs/types.ts";
import { movesSavedSecret } from "../lib/marketing/saved-secret-target.ts";
import { isMcpEnvName } from "../lib/mcp/env-names.ts";

for (const name of ["MCP_WORDPRESS_TOKEN", "MCP_NOTION_TOKEN", "MCP_A", "MCP_KEY_2"]) test(`MCP may read ${name}`, () => assert.ok(isMcpEnvName(name)));
for (const name of [
  "SUPABASE_SERVICE_ROLE_KEY", "SESSION_SECRET", "JOBS_SECRET", "ANTHROPIC_API_KEY", "INGEST_TOKEN", "UNSUBSCRIBE_SECRET",
  "WORDPRESS_APP_PASSWORD", "DATABASE_URL", "PATH", "mcp_token", "XMCP_TOKEN", "MCP_", "MCP_A B", "MCP_A\n", "MCP_" + "A".repeat(80), "", null, 5,
]) {
  test(`MCP may not read ${JSON.stringify(name)}`, () => assert.equal(isMcpEnvName(name), false));
}

const SECRET = "j".repeat(32);
test("the background job accepts its own secret", () => assert.ok(bearerMatches(`Bearer ${SECRET}`, SECRET)));
for (const [name, header, secret] of [
  ["no header", null, SECRET],
  ["a wrong secret", `Bearer ${"x".repeat(32)}`, SECRET],
  ["a prefix of the secret", `Bearer ${SECRET.slice(1)}`, SECRET],
  ["no Bearer word", SECRET, SECRET],
  ["no secret set", `Bearer ${SECRET}`, undefined],
  ["a short secret set", "Bearer abc", "abc"],
  ["an empty token", "Bearer ", SECRET],
]) {
  test(`the background job refuses ${name}`, () => assert.equal(bearerMatches(header, secret), false));
}

test("detects a serverless host", () => {
  assert.ok(isServerless({ AWS_LAMBDA_FUNCTION_NAME: "x" }));
  assert.ok(isServerless({ SITE_ID: "x" }));
  assert.equal(isServerless({}), false);
});

for (const job of [
  { kind: "task", taskId: "abc-123" },
  { kind: "approve", taskId: "abc-123" },
  { kind: "objective", objectiveId: "o1", taskIds: ["t1", "t2"] },
  { kind: "executives", ids: ["cfo", "coo", "chief_of_staff"] },
  { kind: "lessons" },
  { kind: "chosen_tool", taskId: "t1", tool: "audit_technical_seo", params: { url: "https://example.com" } },
  { kind: "task_ended", taskId: "t1" },
  { kind: "ceo_review", objectiveId: "o1", note: "" },
  { kind: "monitor", businessId: "b1", trigger: "scheduled" },
]) {
  test(`accepts a ${job.kind} job`, () => assert.deepEqual(parseJob(job), job));
}
for (const [name, job] of Object.entries({
  nothing: null,
  "a string": "task",
  "an unknown kind": { kind: "shell", cmd: "ls" },
  "a task without an id": { kind: "task" },
  "an id with a path": { kind: "task", taskId: "../etc" },
  "an id with a filter": { kind: "approve", taskId: "1,status.eq.x" },
  "a huge id": { kind: "task", taskId: "a".repeat(100) },
  "too many tasks": { kind: "objective", objectiveId: "o", taskIds: Array(51).fill("t") },
  "a bad task in a list": { kind: "objective", objectiveId: "o", taskIds: ["t", 1] },
  "an unknown executive": { kind: "executives", ids: ["root"] },
  "no executives": { kind: "executives", ids: [] },
})) {
  test(`refuses ${name}`, () => assert.equal(parseJob(job), null));
}
test("drops extra fields", () => assert.deepEqual(parseJob({ kind: "lessons", extra: 1 }), { kind: "lessons" }));

const day = 86_400_000;
const at = (n) => new Date(n * day).toISOString();
const campaign = { status: "approved", approved_at: at(0), end_date: at(10) };
for (const [name, c, done, now, expected] of [
  ["before halfway", campaign, false, 4, null],
  ["at halfway", campaign, false, 5, "midpoint"],
  ["after a finished halfway check", campaign, true, 6, null],
  ["at the end", campaign, true, 10, "readout"],
  ["late, with no halfway check", campaign, false, 20, "readout"],
  ["a draft", { ...campaign, status: "draft" }, false, 20, null],
  ["cancelled", { ...campaign, status: "cancelled" }, false, 20, null],
  ["never approved", { ...campaign, approved_at: null }, false, 20, null],
  ["with a bad date", { ...campaign, end_date: "soon" }, false, 20, null],
]) {
  test(`campaign timer: ${name}`, () => assert.equal(campaignStep(c, done, now * day), expected));
}

const usage = (i, o, w = 0, r = 0) => ({ input_tokens: i, output_tokens: o, cache_write_tokens: w, cache_read_tokens: r });
for (const [model, u, cost] of [
  ["claude-sonnet-4-6", usage(1e6, 0), 3],
  ["claude-sonnet-4-6", usage(0, 1e6), 15],
  ["claude-opus-4-6", usage(1e6, 1e6), 90],
  ["claude-haiku-4-5", usage(1e6, 1e6), 6],
  ["some-new-model", usage(1e6, 1e6), 18],
  ["claude-sonnet-4-6", usage(0, 0, 1e6, 1e6), 4.05],
  ["x", usage(NaN, -5), 0],
]) {
  test(`cost of ${model} ${JSON.stringify(u)}`, () => assert.equal(estimateCostUsd(model, u), cost));
}

const saved = { site_url: "https://a.com", endpoint_url: "https://b.com/hook" };
test("a saved password may go to the same address", () => assert.equal(movesSavedSecret(saved, { site_url: "https://a.com/" }), false));
test("a config without an address moves nothing", () => assert.equal(movesSavedSecret(saved, { username: "u" }), false));
for (const incoming of [{ site_url: "https://evil.com" }, { endpoint_url: "https://b.com.evil.com/hook" }, { site_url: "" }]) {
  test(`refuses to move a saved password to ${JSON.stringify(incoming)}`, () => assert.ok(movesSavedSecret(saved, incoming)));
}

const link = signUnsubscribe("biz", "A@x.io", "secret");
test("an unsubscribe link verifies", () => assert.deepEqual(verifyUnsubscribe(link, "secret"), { businessId: "biz", email: "a@x.io" }));
for (const [name, token, secret] of [["another secret", link, "other"], ["no secret", link, ""], ["a changed link", `${link}x`, "secret"], ["junk", "a.b", "secret"]]) {
  test(`rejects an unsubscribe link with ${name}`, () => assert.equal(verifyUnsubscribe(token, secret), null));
}

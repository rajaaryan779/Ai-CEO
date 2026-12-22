// Run: node lib/meta-ads/client.check.mjs
import assert from "node:assert/strict";
import * as client from "./client.ts";
import { analyze } from "./metrics.ts";
import { sampleReportInput } from "./sample.ts";
import { resolveSource } from "./source.ts";

const { fetchReportInput } = client;
const now = new Date("2026-12-22T12:00:00Z");
const TOKEN = "EAABsecret123";

// --- settings ---
const both = { META_AD_ACCOUNT_ID: "act_123", META_ADS_ACCESS_TOKEN: TOKEN };
assert.throws(() => resolveSource({}), /Meta Ads is not connected/);
assert.throws(() => resolveSource({ META_AD_ACCOUNT_ID: "123" }), /META_ADS_ACCESS_TOKEN/);
assert.throws(() => resolveSource({ META_ADS_ACCESS_TOKEN: TOKEN }), /META_AD_ACCOUNT_ID/);
assert.deepEqual(resolveSource({ META_ADS_SAMPLE_DATA: "1" }), { mode: "sample" });
assert.throws(() => resolveSource({ META_ADS_SAMPLE_DATA: "0" }), /not connected/);
assert.throws(() => resolveSource({ META_ADS_SAMPLE_DATA: "1", META_AD_ACCOUNT_ID: "123" }), /META_ADS_ACCESS_TOKEN/);
assert.equal(resolveSource({ ...both, META_ADS_SAMPLE_DATA: "1" }).mode, "live");
assert.deepEqual(resolveSource({ ...both, META_AD_ACCOUNT_ID: " 123 " }).config, { accountId: "act_123", token: TOKEN, version: "v27.0" });
assert.equal(resolveSource({ ...both, META_GRAPH_API_VERSION: "v28.0" }).config.version, "v28.0");
assert.throws(() => resolveSource({ ...both, META_AD_ACCOUNT_ID: "me/adaccounts" }), /META_AD_ACCOUNT_ID/);
assert.throws(() => resolveSource({ ...both, META_GRAPH_API_VERSION: "27" }), /META_GRAPH_API_VERSION/);
assert.throws(() => resolveSource({ ...both, META_ADS_ACCESS_TOKEN: "bad\ntoken" }), (e) => /META_ADS_ACCESS_TOKEN/.test(e.message) && !e.message.includes("bad"));

// --- client ---
const config = { accountId: "act_123", token: TOKEN, version: "v27.0" };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const insight = (o = {}) => ({ campaign_id: "c1", campaign_name: "Camp", ad_id: "a1", ad_name: "Ad", spend: "420.5", impressions: "1000", frequency: "1.5", inline_link_clicks: "20", actions: [{ action_type: "lead", value: "14" }, { action_type: "offsite_conversion.fb_pixel_lead", value: "14" }], ...o });
function fake(override = () => undefined) {
  const calls = [];
  const impl = async (input, init) => {
    const url = new URL(input);
    calls.push({ url, init });
    const special = await override(url, calls.length);
    if (special) return special;
    if (url.pathname === "/v27.0/act_123") return json({ name: "Acme", currency: "EUR", timezone_name: "Europe/Paris" });
    if (url.pathname.endsWith("/insights")) return json({ data: [insight()] });
    return json({ data: [{ id: "a1", effective_status: "ACTIVE", created_time: "2026-11-01T00:00:00+0000" }] });
  };
  return { impl, calls };
}

const ok = fake();
const input = await fetchReportInput(config, now, ok.impl);
assert.equal(ok.calls.length, 8);
for (const { url, init } of ok.calls) {
  assert.equal(url.origin, "https://graph.facebook.com");
  assert.equal(init.method, "GET");
  assert.equal(init.redirect, "error");
  assert.equal(init.body, undefined);
  assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.ok(!url.href.includes(TOKEN));
}
const insightCalls = ok.calls.filter((c) => c.url.pathname === "/v27.0/act_123/insights");
assert.deepEqual(insightCalls.map((c) => c.url.searchParams.get("level")).sort(), ["account", "account", "ad", "ad", "campaign", "campaign"]);
assert.equal(new Set(insightCalls.map((c) => c.url.searchParams.get("time_range"))).size, 2);
assert.equal(input.currency, "EUR");
assert.equal(input.accountName, "Acme");
assert.deepEqual(input.current.campaigns[0], { id: "c1", name: "Camp", spend: 420.5, impressions: 1000, frequency: 1.5, linkClicks: 20, leads: 14 });
assert.equal(input.current.ads[0].id, "a1");
assert.equal(input.current.since, "2026-12-15");
assert.deepEqual(input.ads, [{ id: "a1", status: "ACTIVE", createdAt: "2026-11-01T00:00:00+0000" }]);

// Missing fields are null, never 0; a reported 0 stays 0.
const sparse = await fetchReportInput(config, now, fake((u) => u.pathname.endsWith("/insights") ? json({ data: [{ campaign_id: "c1", campaign_name: "Camp", ad_id: "a1", ad_name: "Ad", spend: "0", impressions: "", actions: [{ action_type: "link_click", value: "3" }] }] }) : undefined).impl);
assert.deepEqual(sparse.current.campaigns[0], { id: "c1", name: "Camp", spend: 0, impressions: null, frequency: null, linkClicks: null, leads: null });
// No activity at all.
const empty = await fetchReportInput(config, now, fake((u) => (u.pathname === "/v27.0/act_123" ? undefined : json({ data: [] }))).impl);
assert.equal(empty.current.account, null);

// Several pages: the cursor is used, Meta's "next" address is not.
const paged = fake((u) => {
  if (u.searchParams.get("level") !== "campaign") return;
  return u.searchParams.get("after") === "CUR"
    ? json({ data: [insight({ campaign_id: "c2" })], paging: { cursors: { after: "END" } } })
    : json({ data: [insight()], paging: { cursors: { after: "CUR" }, next: `https://evil.example/?access_token=${TOKEN}` } });
});
const two = await fetchReportInput(config, now, paged.impl);
assert.deepEqual(two.current.campaigns.map((r) => r.id), ["c1", "c2"]);
assert.ok(paged.calls.every((c) => c.url.host === "graph.facebook.com"));
const endless = fake((u) => u.searchParams.get("level") === "ad" ? json({ data: [insight()], paging: { cursors: { after: "X" }, next: "y" } }) : undefined);
await assert.rejects(fetchReportInput(config, now, endless.impl), /too many results/);
// A next page without a cursor means results are missing.
await assert.rejects(fetchReportInput(config, now, fake((u) => u.searchParams.get("level") === "ad" ? json({ data: [insight()], paging: { next: "y" } }) : undefined).impl), /incomplete/);

// Errors: plain, and never with the token.
const failing = (reply) => fetchReportInput(config, now, fake((u) => (u.searchParams.get("level") === "ad" ? reply() : undefined)).impl);
const clean = (re) => (e) => re.test(e.message) && !e.message.includes(TOKEN) && !String(e.cause ?? "").includes(TOKEN);
const metaError = (code, status = 400) => () => json({ error: { code, message: `bad ${TOKEN}` } }, status);
await assert.rejects(failing(metaError(190, 401)), clean(/expired or invalid/));
await assert.rejects(failing(metaError(200, 403)), clean(/permission/));
await assert.rejects(failing(metaError(10)), clean(/permission/));
await assert.rejects(failing(metaError(17)), clean(/limit/));
await assert.rejects(failing(metaError(80000)), clean(/limit/));
await assert.rejects(failing(metaError(100)), clean(/META_AD_ACCOUNT_ID/));
await assert.rejects(failing(metaError(2635)), clean(/META_GRAPH_API_VERSION/));
await assert.rejects(failing(metaError(1, 200)), clean(/refused the request/)); // error body with status 200
await assert.rejects(failing(() => { throw new Error(`socket ${TOKEN}`); }), clean(/could not reach Meta/));
await assert.rejects(failing(() => new Response("<html>", { status: 502 })), clean(/unreadable reply/));
await assert.rejects(failing(() => json({})), clean(/unreadable reply/));
await assert.rejects(fetchReportInput(config, now, fake((u) => (u.pathname === "/v27.0/act_123" ? json({ name: "x" }) : undefined)).impl), clean(/currency or time zone/));
// Nothing else is exported, so there is no other way to call Meta.
assert.deepEqual(Object.keys(client), ["fetchReportInput"]);

// --- sample data covers every case the report handles ---
const sample = analyze(sampleReportInput(now), now);
for (const v of ["tired", "too_new", "inactive", "unknown", "ok"]) assert.ok(sample.ads.some((a) => a.verdict === v), `sample has no ${v} ad`);
assert.ok(sample.campaigns.some((c) => c.metrics.leads.current === null && c.metrics.spend.current !== null));
assert.ok(sample.campaigns.some((c) => c.metrics.spend.previous === null));

console.log("meta ads client checks passed");

import assert from "node:assert/strict";
import { isPlaceholderName, monitoringPlan, summarizeRun, dataProblems, monitorDue, subjectOf, PRICING_CAP } from "./monitoring.ts";

// Placeholder business names
assert.equal(isPlaceholderName(""), true);
assert.equal(isPlaceholderName(null), true);
assert.equal(isPlaceholderName("  My Business "), true);
assert.equal(isPlaceholderName("Acme Inc."), true);
assert.equal(isPlaceholderName("OyeLabs"), false);

// Plan: competitor checks only when competitors exist, pricing capped and deduped, news for a real name
const many = ["https://www.a.com/", "a.com", "B.com", "c.com", "d.com", "e.com", "f.com", ""];
const plan = monitoringPlan(many, "OyeLabs");
assert.deepEqual(plan.map((c) => c.tool), [
  "monitor_competitors",
  "detect_site_changes",
  ...Array(PRICING_CAP).fill("track_competitor_pricing"),
  "monitor_news_and_mentions",
]);
assert.deepEqual(plan.filter((c) => c.tool === "track_competitor_pricing").map((c) => c.params.domain), ["a.com", "b.com", "c.com", "d.com", "e.com"]);
assert.ok(plan.filter((c) => c.tool !== "monitor_competitors").every((c) => c.params.report === false));
assert.equal(plan.at(-1).params.query, "OyeLabs");
assert.deepEqual(monitoringPlan([], "Test"), []);
assert.deepEqual(monitoringPlan([], "OyeLabs").map((c) => c.tool), ["monitor_news_and_mentions"]);
assert.deepEqual(monitoringPlan(["x.io"], "").map((c) => c.tool), ["monitor_competitors", "detect_site_changes", "track_competitor_pricing"]);
assert.deepEqual(monitoringPlan([], "", "https://www.acme.com/").map((c) => [c.tool, c.params.domain]), [["monitor_seo_changes", "acme.com"]]);
assert.equal(subjectOf({ tool: "monitor_competitors", params: {} }), "all tracked");
assert.equal(subjectOf(plan[2]), "a.com");

// Summary
assert.match(summarizeRun([]), /Nothing to monitor/);
const s = summarizeRun([
  { tool: "monitor_competitors", subject: "all tracked", ok: true, summary: "Checked 3: 1 changed" },
  { tool: "track_competitor_pricing", subject: "a.com", ok: false, summary: "timeout" },
]);
assert.match(s, /^Monitoring: 1\/2 checks ok\./);
assert.match(s, /FAILED track_competitor_pricing \(a\.com\): timeout/);
// a check that ran but reports unreachable sites or source errors is not "ok"
const partial = summarizeRun([
  { tool: "monitor_competitors", subject: "all tracked", ok: true, summary: "Checked 3: 1 changed, 1 unchanged, 1 unreachable", problems: 1 },
  { tool: "monitor_news_and_mentions", subject: "OyeLabs", ok: true, summary: "4 articles", problems: 0 },
]);
assert.match(partial, /^Monitoring: 1\/2 checks ok, 1 partial\./);
assert.match(partial, /PARTIAL \(1 problem\(s\)\) monitor_competitors/);
assert.equal(dataProblems({ competitors: [{ domain: "a", changed: false }, { domain: "b", error: "timeout" }] }), 1);
assert.equal(dataProblems({ sites: [{ domain: "a", failed: ["x.xml: timeout"], errors: ["/sitemap.xml: HTTP 404"] }, { domain: "b", error: "no sitemap" }, { domain: "c", failed: [] }] }), 2);
assert.equal(dataProblems({ errors: ["gdelt artlist: HTTP 429"] }), 1);
assert.equal(dataProblems({ errors: [] }), 0);
assert.equal(dataProblems(null), 0);
assert.ok(summarizeRun(Array(200).fill({ tool: "monitor_competitors", subject: "x", ok: true, summary: "y".repeat(50) })).length <= 2000);

// Single-loop guarantee
const T0 = Date.parse("2026-12-20T00:00:00Z");
const ago = (h) => new Date(T0 - h * 36e5).toISOString();
assert.equal(monitorDue({ enabled: true }, ago(100), ago(25), T0), true);
assert.equal(monitorDue({ enabled: true }, ago(100), ago(23), T0), false);
assert.equal(monitorDue({ enabled: true }, ago(100), null, T0), true);
assert.equal(monitorDue({ enabled: true }, ago(0.5), null, T0), false, "turning it on already started a run");
assert.equal(monitorDue({ enabled: false }, ago(100), null, T0), false);
assert.equal(monitorDue(null, null, null, T0), false);

console.log("monitoring.check: ok");

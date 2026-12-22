// Run: node lib/meta-ads/metrics.check.mjs
import assert from "node:assert/strict";
import { analyze, compareRows, judgeAd, weekWindows } from "./metrics.ts";

// Today is excluded, and "today" is the ad account's day, not the server's.
assert.deepEqual(weekWindows(new Date("2026-12-22T03:00:00Z"), "America/New_York"), {
  current: { since: "2026-12-14", until: "2026-12-20" },
  previous: { since: "2026-12-07", until: "2026-12-13" },
});
// Across a month end and a daylight-saving change.
assert.deepEqual(weekWindows(new Date("2026-11-03T12:00:00Z"), "America/New_York"), {
  current: { since: "2026-10-27", until: "2026-11-02" },
  previous: { since: "2026-10-20", until: "2026-10-26" },
});

const row = (o = {}) => ({ id: "1", name: "A", spend: 420, impressions: 10000, frequency: 2, linkClicks: 310, leads: 14, ...o });
const c = compareRows(row(), row({ spend: 400, linkClicks: 392, leads: 18 }));
assert.equal(c.metrics.spend.change, 0.05);
assert.equal(c.metrics.costPerLead.current, 30);
assert.equal(c.metrics.ctr.current, 0.031);
assert.equal(c.metrics.cpm.current, 42);
assert.equal(c.smallNumbers, false);
assert.equal(compareRows(row({ leads: 10 }), row()).smallNumbers, false);
assert.equal(compareRows(row({ leads: 9 }), row()).smallNumbers, true);
assert.equal(compareRows(row(), row({ leads: 9 })).smallNumbers, true);
// Missing stays missing, and a ratio over zero is missing.
assert.equal(compareRows(row({ leads: null }), row()).metrics.leads.change, null);
assert.equal(compareRows(row({ leads: null }), row({ leads: null })).smallNumbers, false);
assert.equal(compareRows(row({ leads: 0 }), row()).metrics.leads.current, 0);
assert.equal(compareRows(row({ leads: 0 }), row()).metrics.costPerLead.current, null);
assert.equal(compareRows(row({ impressions: 0 }), row()).metrics.ctr.current, null);
assert.equal(compareRows(row(), row({ leads: 0 })).metrics.leads.change, null);
// Ran in one week only.
assert.equal(compareRows(row(), null).metrics.spend.previous, null);
assert.equal(compareRows(row(), null).metrics.spend.change, null);
assert.equal(compareRows(null, row()).name, "A");

// Ad verdicts: each limit just met and just missed.
const now = new Date("2026-12-22T12:00:00Z");
const hoursAgo = (h) => new Date(now.getTime() - h * 3_600_000).toISOString();
const old = { id: "1", status: "ACTIVE", createdAt: hoursAgo(720) };
const before = row({ spend: 100, linkClicks: 200 });
const verdict = (cur = {}, info = old, prev = before) =>
  judgeAd(compareRows(row({ spend: 130, linkClicks: 150, frequency: 2.51, ...cur }), prev), info, now);
assert.equal(verdict(), "tired");
assert.equal(verdict({ frequency: 2.5 }), "ok");
assert.equal(verdict({ linkClicks: 151 }), "ok");
assert.equal(verdict({ spend: 129 }), "ok");
assert.equal(verdict({}, { ...old, createdAt: hoursAgo(71) }), "too_new");
assert.equal(verdict({}, { ...old, createdAt: hoursAgo(72) }), "tired");
assert.equal(verdict({ impressions: 999 }), "too_new");
assert.equal(verdict({ impressions: null }), "unknown");
assert.equal(verdict({ frequency: null }), "unknown");
assert.equal(verdict({}, old, null), "unknown");
assert.equal(verdict({}, { ...old, status: "PAUSED" }), "inactive");
assert.equal(verdict({}, null), "unknown"); // no details for this ad
assert.equal(verdict({}, { ...old, createdAt: "not a date" }), "unknown");

// Union of both weeks, highest current spend first, missing last.
const week = (campaigns, ads = []) => ({ since: "", until: "", account: null, campaigns, ads });
const a = analyze(
  {
    accountName: "x", currency: "USD", timezone: "UTC", ads: [old],
    current: week([row({ id: "low", spend: 5 }), row({ id: "high", spend: 50 })], [row()]),
    previous: week([row({ id: "gone", spend: 90 }), row({ id: "low", spend: 5 })], [row(), row({ id: "2" })]),
  },
  now,
);
assert.deepEqual(a.campaigns.map((x) => x.id), ["high", "low", "gone"]);
assert.deepEqual(a.ads.map((x) => x.id), ["1", "2"]);
assert.equal(a.account, null);

console.log("meta ads metrics checks passed");

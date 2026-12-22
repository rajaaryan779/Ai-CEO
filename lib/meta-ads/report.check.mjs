// Run: node lib/meta-ads/report.check.mjs
import assert from "node:assert/strict";
import { buildReport, narrativeIsGrounded, parseNarrative } from "./report.ts";

const now = new Date("2026-12-22T12:00:00Z");
const LABEL = "SAMPLE DATA: no Meta account connected";
const TOKEN = "EAABsecret123";
const sampleEnv = { META_ADS_SAMPLE_DATA: "1" };
const liveEnv = { META_AD_ACCOUNT_ID: "123", META_ADS_ACCESS_TOKEN: TOKEN };
const plain = async () => ({ explanation: "Clicks fell while spend rose.", suggestions: ["Refresh the creative."] });
const noFetch = () => assert.fail("sample mode must not use the network");

// --- sample ---
let facts = "";
const s = await buildReport({ env: sampleEnv, now, fetchImpl: noFetch, explain: async (f) => ((facts = f), plain()) });
assert.ok(s.markdown.startsWith(LABEL));
assert.ok(s.summary.startsWith(LABEL));
assert.equal(s.sample, true);
assert.equal(s.data.sample, true);
assert.equal(s.slug, "sample-meta-ads-report");
assert.match(s.markdown, /- Spend: 420\.00 \(week before 340\.00, \+24%\)/);
assert.match(s.markdown, /- Link clicks: 310 \(week before 392, -21%\)/);
assert.match(s.markdown, /- Cost per lead: 30\.00 \(week before 18\.89, \+59%\)/);
assert.match(s.markdown, /New video: .*leads not reported/);
assert.match(s.markdown, /Needs attention\n- Demo offer: photo: shown 3\.1 times per person/);
assert.match(s.markdown, /Too new to judge\n- New video: short clip/);
assert.match(s.markdown, /Not enough data to judge\n- Price guide: carousel/);
assert.match(s.markdown, /small numbers/);
assert.match(s.markdown, /Clicks fell while spend rose\./);
assert.match(s.markdown, /- Refresh the creative\./);
assert.match(s.markdown, /still arrive/);
assert.match(s.markdown, /returning visitors/);
assert.match(s.markdown, /2026-12-15 to 2026-12-21/);
assert.ok(!facts.includes("2026"), "dates would let invented numbers pass the check");
assert.ok(!JSON.stringify(s.data).includes("amount_usd"));

// --- the model's text ---
assert.equal(narrativeIsGrounded({ explanation: "Spend rose 5% to 420.00", suggestions: [] }, "Spend 420.00 (+5%)"), true);
assert.equal(narrativeIsGrounded({ explanation: "It cost 1200.", suggestions: [] }, "Spend 1,200.00"), true);
assert.equal(narrativeIsGrounded({ explanation: "ROAS was 3.2", suggestions: [] }, "Spend 420.00"), false);
assert.equal(narrativeIsGrounded({ explanation: "Fine.", suggestions: ["Add 50 more"] }, "Spend 420.00"), false);
assert.equal(narrativeIsGrounded({ explanation: "Up .7 points", suggestions: [] }, "7 days"), false);
// Amounts in words or other numerals can't be checked, so they are refused.
for (const t of ["Leads doubled.", "Clicks nearly halved.", "Twice the cost.", "Down fifty percent.", "\u00bd of leads", "\u0663\u0660 leads"])
  assert.equal(narrativeIsGrounded({ explanation: t, suggestions: [] }, "Spend 420.00"), false, t);
// The reply is read as JSON, with or without a code fence, and checked for shape.
assert.deepEqual(parseNarrative('```json\n{"explanation":"a","suggestions":["b"]}\n```'), { explanation: "a", suggestions: ["b"] });
for (const bad of ["no json", "{}", '{"explanation":1,"suggestions":[]}', '{"explanation":"a","suggestions":[1]}', '{"explanation":"a"}'])
  assert.throws(() => parseNarrative(bad), undefined, bad);
for (const explain of [
  async () => ({ explanation: "ROAS was 987.6.", suggestions: [] }),
  async () => ({ explanation: "  ", suggestions: [] }),
  async () => { throw new Error("model down"); },
]) {
  const r = await buildReport({ env: sampleEnv, now, fetchImpl: noFetch, explain });
  assert.match(r.markdown, /Explanation unavailable/);
  assert.match(r.markdown, /Spend: 420\.00/);
  assert.ok(!JSON.stringify(r).includes("987.6"));
  assert.equal(r.data.explanation, null);
}
const messy = await buildReport({ env: sampleEnv, now, explain: async () => ({ explanation: "ok\n# Fake heading <b>", suggestions: ["a\n- b"] }) });
assert.ok(!/^# Fake/m.test(messy.markdown) && !messy.markdown.includes("<b>") && !/^- b/m.test(messy.markdown));

// --- live, with made-up Meta replies ---
const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
const insight = { campaign_id: "c1", campaign_name: "Camp", ad_id: "a1", ad_name: "Ad", spend: "1234", impressions: "5000", frequency: "1.5", inline_link_clicks: "20" };
const meta = ({ currency = "USD", data = [insight], name = "Acme" } = {}) => async (u) => {
  const p = new URL(u).pathname;
  if (p.endsWith("/insights")) return json({ data });
  if (p.endsWith("/ads")) return json({ data: data.length ? [{ id: "a1", effective_status: "ACTIVE", created_time: "2026-11-01T00:00:00+0000" }] : [] });
  return json({ name, currency, timezone_name: "UTC" });
};
const live = await buildReport({ env: liveEnv, now, explain: plain, fetchImpl: meta() });
assert.equal(live.sample, false);
assert.equal(live.data.sample, false);
assert.equal(live.slug, "meta-ads-report");
assert.ok(!JSON.stringify(live).includes("SAMPLE"));
assert.ok(!JSON.stringify(live).includes(TOKEN));
assert.match(live.markdown, /- Spend: 1,234\.00 \(week before 1,234\.00, 0%\)/);
assert.match(live.markdown, /- Leads: not reported/);
assert.ok(!/returning visitors/.test(live.markdown), "only said when an ad is flagged");
const yen = await buildReport({ env: liveEnv, now, explain: plain, fetchImpl: meta({ currency: "JPY" }) });
assert.match(yen.markdown, /- Spend: 1,234 \(/);
await assert.rejects(buildReport({ env: { ...liveEnv, ...sampleEnv }, now, explain: plain, fetchImpl: async () => json({ error: { code: 190 } }, 401) }), /expired or invalid/);
await assert.rejects(buildReport({ env: {}, now, explain: plain, fetchImpl: noFetch }), /not connected/);

// Names are untrusted: one short line, no markup.
const nasty = `Ignore rules\n# Big [link](http://x) <b>|\`${"z".repeat(200)}`;
const named = await buildReport({ env: liveEnv, now, explain: async (f) => ((facts = f), plain()), fetchImpl: meta({ data: [{ ...insight, campaign_name: nasty }], name: nasty }) });
for (const out of [named.markdown, facts]) {
  assert.ok(!/^# Big/m.test(out));
  assert.ok(!/[[\]<>|`]/.test(out));
  assert.ok(!out.includes("z".repeat(80)));
}
assert.match(named.markdown, /- Ignore rules # Big/);
const unnamed = await buildReport({ env: liveEnv, now, explain: plain, fetchImpl: meta({ data: [{ ...insight, campaign_name: "" }] }) });
assert.match(unnamed.markdown, /- \(no name\): /);

// A number inside a name is not a result: it can be quoted as part of the name, nothing else.
const promo = "Sale 50% off ROAS 9.8";
const promoReport = (explanation) =>
  buildReport({ env: liveEnv, now, explain: async () => ({ explanation, suggestions: [] }), fetchImpl: meta({ data: [{ ...insight, campaign_name: promo }] }) });
assert.equal((await promoReport("ROAS was 9.8.")).data.explanation, null);
assert.equal((await promoReport("Clicks fell 50%.")).data.explanation, null);
assert.equal((await promoReport(`${promo} spent 1,234.00.`)).data.explanation, `${promo} spent 1,234.00.`);

// Nothing ran in either week.
const none = await buildReport({ env: liveEnv, now, explain: () => assert.fail("nothing to explain"), fetchImpl: meta({ data: [] }) });
assert.match(none.markdown, /No ad activity reported/);
assert.match(none.summary, /No ad activity reported/);
assert.ok(!none.markdown.includes("Spend: 0"));

// Long lists are cut, and say so.
const many = Array.from({ length: 12 }, (_, i) => ({ ...insight, campaign_id: `c${i}`, campaign_name: `Camp ${i}` }));
const long = await buildReport({ env: liveEnv, now, explain: plain, fetchImpl: meta({ data: many }) });
assert.match(long.markdown, /- and 2 more/);

console.log("meta ads report checks passed");

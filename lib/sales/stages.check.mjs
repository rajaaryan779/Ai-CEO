// Run: node lib/sales/stages.check.mjs
import assert from "node:assert/strict";
import { checkMove, nextStage, STAGES } from "./stages.ts";
import { consentRefusal, scoreLead } from "./score.ts";

const move = (from, to, extra = {}) => checkMove({ from, to, by: "sales", ...extra });
const refused = (r, re) => {
  assert.equal(r.ok, false);
  if (re) assert.match(r.reason, re);
};
const good = "Buyer agreed to review the annual quote for 24 seats";

// Proposal without evidence is refused (sales.md §12 phase 1 test).
refused(move("discovery", "proposal"), /needs evidence/);
refused(move("discovery", "proposal", { evidence: "   " }), /needs evidence/);
refused(move("discovery", "proposal", { evidence: "ok" }), /needs evidence/);
assert.deepEqual(move("discovery", "proposal", { evidence: good }), { ok: true });

// One stage at a time, forward only; unknown stages refused.
assert.deepEqual(move("qualified", "contacted", { evidence: "First email sent on 24 Nov" }), { ok: true });
refused(move("qualified", "proposal", { evidence: good }), /one stage at a time/);
refused(move("proposal", "contacted", { evidence: good }), /one stage at a time/);
refused(move("contacted", "contacted", { evidence: good }), /already in/);
refused(move("contacted", "negotiation", { evidence: good }), /not a stage/);

// Discovery is recorded by a person.
refused(move("conversation", "discovery", { evidence: good }), /Only a person/);
assert.deepEqual(move("conversation", "discovery", { evidence: good, by: "human" }), { ok: true });

// Closed won needs a signed order or subscription id, and only from Proposal.
refused(move("proposal", "closed_won"), /needs evidence/);
refused(move("proposal", "closed_won", { evidence: "They seem very excited about it" }), /signed order/);
assert.deepEqual(move("proposal", "closed_won", { evidence: "Signed order form, 24 seats annual" }), { ok: true });
assert.deepEqual(move("proposal", "closed_won", { evidence: "Paid subscription sub_1Q2w3E" }), { ok: true });
refused(move("conversation", "closed_won", { evidence: "Signed order form received" }), /one stage at a time/);

// Closed lost needs a listed reason, from any open stage; closed deals never move.
refused(move("contacted", "closed_lost"), /needs a reason/);
refused(move("contacted", "closed_lost", { lostReason: "they ghosted" }), /needs a reason/);
assert.deepEqual(move("contacted", "closed_lost", { lostReason: "no_decision" }), { ok: true });
refused(move("closed_won", "closed_lost", { lostReason: "price" }), /closed deals do not move/);
refused(move("closed_lost", "qualified", { evidence: good }), /closed deals do not move/);

assert.equal(nextStage("proposal"), "closed_won");
assert.equal(nextStage("closed_lost"), null);
assert.equal(STAGES.length, 7);

// Lead score: fit + intent with reasons, capped at 100.
const best = scoreLead({ role: "Medical Director", product_type: "lab report extraction", budget_usd: 8000, intent: "discovery_call", launch_within_days: 60 });
assert.equal(best.score, 100);
assert.equal(best.reasons.length, 5);
assert.ok(best.reasons.some((r) => r.includes("start within 60 days")));
assert.equal(scoreLead({}).score, 0);
// Whole words only: "Coordinator" is not "COO".
assert.equal(scoreLead({ role: "Project Coordinator" }).score, 0);
assert.equal(scoreLead({ role: "Product Lead" }).score, 15);
// A need, a budget and a quote request, but no role: fit 45 plus intent 20.
assert.equal(scoreLead({ product_type: "document automation", budget_usd: 20000, intent: "quote_request" }).score, 65);
// No decision role and no urgency: the need, the budget and the demo view still count.
const weak = scoreLead({ product_type: "workflow automation", budget_usd: 300, role: "Student", intent: "demo_view", launch_within_days: 365 });
assert.equal(weak.score, 55);
assert.ok(weak.reasons.some((r) => r.includes("no urgency yet")));

// Consent basis: required, and a published work email needs its source URL.
assert.match(consentRefusal(undefined), /needs a consent basis/);
assert.match(consentRefusal("bought_list"), /needs a consent basis/);
assert.match(consentRefusal("published_work_email"), /source URL/);
assert.equal(consentRefusal("published_work_email", "https://acme.example/team"), null);
assert.equal(consentRefusal("inbound"), null);

console.log("stages.check: all passed");

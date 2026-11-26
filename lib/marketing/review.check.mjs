// Run: node lib/marketing/review.check.mjs
import assert from "node:assert/strict";
import { marketingReviewFacts } from "./review.ts";

const now = new Date("2026-11-24T12:00:00Z");
const d = (days) => new Date(now.getTime() - days * 864e5).toISOString();

const f = marketingReviewFacts({
  now,
  campaigns: [
    { name: "A", status: "completed", end_date: d(10), progress_pct: 80, hit: true },
    { name: "B", status: "completed", end_date: d(20), progress_pct: 40, hit: false },
    { name: "Old", status: "completed", end_date: d(120), progress_pct: 90, hit: true },
    { name: "Live", status: "approved", end_date: d(-5), progress_pct: 30, hit: null },
    { name: "Draft", status: "draft", end_date: d(-30), progress_pct: null, hit: null },
  ],
  content: [
    { kind: "social", channel: "linkedin", status: "published", created_at: d(2), published_at: d(1) },
    { kind: "social", channel: "linkedin", status: "in_review", created_at: d(1), published_at: null },
    { kind: "newsletter", channel: null, status: "blocked", created_at: d(3), published_at: null },
    { kind: "social", channel: "linkedin", status: "published", created_at: d(20), published_at: d(19) },
  ],
  gate: [
    { passed: true, reasons: ["ok"], created_at: d(1) },
    { passed: false, reasons: ["never say banned phrases (found: guaranteed)"], created_at: d(2) },
    { passed: false, reasons: ["never say banned phrases (found: guaranteed)"], created_at: d(3) },
    { passed: false, reasons: ["old"], created_at: d(30) },
  ],
  attempts: [
    { tool: "publish_social_post", dry_run: true, created_at: d(1) },
    { tool: "publish_social_post", refused: "daily limit", created_at: d(1) },
    { tool: "send_newsletter", dry_run: true, recipients: 12, created_at: d(2) },
  ],
  subscribers: 40,
  suppressions: [
    { reason: "unsubscribe", created_at: d(1) },
    { reason: "unsubscribe", created_at: d(2) },
    { reason: "bounce", created_at: d(40) },
  ],
  tasks: [
    { status: "done", created_at: d(1) },
    { status: "failed", created_at: d(2) },
    { status: "done", created_at: d(30) },
  ],
  messagingUpdatedAt: d(45),
});

// Old campaign (outside 90 days) is not counted; 1 hit of 2.
assert.equal(f.campaigns.completed_last_90_days, 2);
assert.equal(f.campaigns.hit_rate_pct, 50);
assert.deepEqual(f.campaigns.running, [{ name: "Live", ends: d(-5).slice(0, 10), progress_pct: 30 }]);
assert.equal(f.campaigns.drafts_waiting_for_approval, 1);

assert.equal(f.content.drafted, 3);
assert.deepEqual(f.content.drafted_by_kind, { social: 2, newsletter: 1 });
assert.equal(f.content.published, 1);
assert.deepEqual(f.content.published_by_channel, { linkedin: 1 });
assert.equal(f.content.waiting_for_review, 1);

assert.equal(f.publish_gate.checks, 3);
assert.equal(f.publish_gate.blocked, 2);
assert.equal(f.publish_gate.failure_rate_pct, 67);
assert.deepEqual(f.publish_gate.top_reasons, [{ reason: "never say banned phrases (found: guaranteed)", times: 2 }]);

assert.equal(f.publishing.posts, 1);
assert.equal(f.publishing.newsletters, 1);
assert.equal(f.publishing.newsletter_recipients, 12);
assert.equal(f.publishing.refused, 1);
assert.equal(f.publishing.dry_run, true);

assert.equal(f.audience.subscribers_with_consent, 40);
assert.equal(f.audience.unsubscribed_or_blocked_total, 3);
assert.deepEqual(f.audience.new_suppressions, { unsubscribe: 2 });

assert.deepEqual(f.tasks, { done: 1, failed: 1 });
assert.equal(f.messaging_house_age_days, 45);

// Empty week: no divisions by zero.
const empty = marketingReviewFacts({ now, campaigns: [], content: [], gate: [], attempts: [], subscribers: 0, suppressions: [], tasks: [], messagingUpdatedAt: null });
assert.equal(empty.campaigns.hit_rate_pct, null);
assert.equal(empty.publish_gate.failure_rate_pct, null);
assert.equal(empty.messaging_house_age_days, null);

console.log("marketing review facts ok");

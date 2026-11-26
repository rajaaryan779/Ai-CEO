// Pure counting for the weekly Marketing review (docs/departments/marketing.md §9).
// The reviewer in lib/agents/executives.ts loads the rows; this turns them into
// the facts the model may quote. Every number here is checked by review.check.mjs.

export type ReviewInput = {
  now: Date;
  campaigns: { name: string; status: string; end_date: string; progress_pct: number | null; hit: boolean | null }[];
  content: { kind: string; channel: string | null; status: string; created_at: string; published_at: string | null }[];
  gate: { passed: boolean; reasons: string[]; created_at: string }[];
  attempts: { tool: string; dry_run?: boolean; refused?: string; recipients?: number; created_at: string }[];
  subscribers: number;
  suppressions: { reason: string; created_at: string }[];
  tasks: { status: string; created_at: string }[];
  messagingUpdatedAt: string | null;
};

const DAY = 864e5;
const count = <T>(rows: T[], key: (r: T) => string) =>
  rows.reduce<Record<string, number>>((acc, r) => ((acc[key(r)] = (acc[key(r)] ?? 0) + 1), acc), {});

export function marketingReviewFacts(input: ReviewInput) {
  const weekAgo = input.now.getTime() - 7 * DAY;
  const quarterAgo = input.now.getTime() - 90 * DAY;
  const inWeek = (iso: string | null) => iso !== null && Date.parse(iso) >= weekAgo;

  const finished = input.campaigns.filter((c) => c.status === "completed" && Date.parse(c.end_date) >= quarterAgo);
  const hits = finished.filter((c) => c.hit).length;
  const drafted = input.content.filter((c) => inWeek(c.created_at));
  const published = input.content.filter((c) => c.status === "published" && inWeek(c.published_at));
  const gate = input.gate.filter((g) => inWeek(g.created_at));
  const failed = gate.filter((g) => !g.passed);
  const attempts = input.attempts.filter((a) => inWeek(a.created_at));
  const tasks = input.tasks.filter((t) => inWeek(t.created_at));

  return {
    period: "last 7 days",
    campaigns: {
      running: input.campaigns
        .filter((c) => c.status === "approved")
        .map((c) => ({ name: c.name, ends: c.end_date.slice(0, 10), progress_pct: c.progress_pct })),
      completed_last_90_days: finished.length,
      hit_rate_pct: finished.length ? Math.round((hits / finished.length) * 100) : null,
      drafts_waiting_for_approval: input.campaigns.filter((c) => c.status === "draft").length,
    },
    content: {
      drafted: drafted.length,
      drafted_by_kind: count(drafted, (c) => c.kind),
      published: published.length,
      published_by_channel: count(published, (c) => c.channel ?? "none"),
      waiting_for_review: input.content.filter((c) => c.status === "in_review").length,
    },
    publish_gate: {
      checks: gate.length,
      blocked: failed.length,
      failure_rate_pct: gate.length ? Math.round((failed.length / gate.length) * 100) : null,
      top_reasons: Object.entries(count(failed.flatMap((g) => g.reasons.map((r) => ({ r }))), (x) => x.r))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([reason, times]) => ({ reason, times })),
    },
    publishing: {
      posts: attempts.filter((a) => a.tool === "publish_social_post" && !a.refused).length,
      newsletters: attempts.filter((a) => a.tool === "send_newsletter" && !a.refused).length,
      newsletter_recipients: attempts.filter((a) => a.tool === "send_newsletter").reduce((s, a) => s + (a.recipients ?? 0), 0),
      refused: attempts.filter((a) => a.refused).length,
      dry_run: attempts.some((a) => a.dry_run) || attempts.length === 0,
    },
    audience: {
      subscribers_with_consent: input.subscribers,
      unsubscribed_or_blocked_total: input.suppressions.length,
      new_suppressions: count(
        input.suppressions.filter((s) => inWeek(s.created_at)),
        (s) => s.reason,
      ),
    },
    tasks: { done: tasks.filter((t) => t.status === "done").length, failed: tasks.filter((t) => t.status === "failed").length },
    messaging_house_age_days: input.messagingUpdatedAt
      ? Math.floor((input.now.getTime() - Date.parse(input.messagingUpdatedAt)) / DAY)
      : null,
  };
}

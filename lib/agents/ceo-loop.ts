// Pure decisions for the CEO's review loop (no I/O), so ceo-loop.check.mjs can test them.

// Follow-up rounds the CEO may start on its own per goal; after that it asks the founder.
export const MAX_CEO_ROUNDS = 3;
// A review that never reported back (server restart) stops blocking new ones after this long.
export const REVIEW_LOCK_MS = 10 * 60_000;

export type ReviewVerdict = "complete" | "continue" | "ask_founder";
export type ReviewOutcome = "met" | "continue" | "ask_founder";

export function decideReview(input: {
  verdict: ReviewVerdict;
  // The goal targets a tracked KPI, so code (not the model) says whether it was reached.
  measurable: boolean;
  targetReached: boolean;
  doneCount: number;
  nextTaskCount: number;
  // Rounds the CEO already started on its own for this goal.
  priorRounds: number;
  // The founder asked for this review, so one more round is allowed past the limit.
  byFounder?: boolean;
}): { outcome: ReviewOutcome; note: string | null } {
  if (input.measurable && input.targetReached) return { outcome: "met", note: null };
  if (input.verdict === "complete") {
    if (input.measurable) return { outcome: "ask_founder", note: "The planned work is finished, but the target number has not been reached yet." };
    if (!input.doneCount) return { outcome: "ask_founder", note: "No task finished successfully, so this goal can't be closed." };
    return { outcome: "met", note: null };
  }
  if (input.verdict === "continue") {
    if (!input.nextTaskCount) return { outcome: "ask_founder", note: "The CEO wants to continue but named no next task." };
    if (input.priorRounds >= MAX_CEO_ROUNDS && !input.byFounder) {
      return { outcome: "ask_founder", note: `The CEO already ran ${input.priorRounds} follow-up rounds on this goal. Review it again to allow one more.` };
    }
    return { outcome: "continue", note: null };
  }
  return { outcome: "ask_founder", note: null };
}

type LoopEvent = { id: string; type: string; created_at: string };

// Which review runs when two tasks of a goal finish together: the oldest start since the
// last finished review. `events` holds this goal's ceo_review* events, in any order.
export function reviewLockHolder(events: LoopEvent[], now: number): string | null {
  const at = (e: LoopEvent) => Date.parse(e.created_at);
  const finished = Math.max(0, ...events.filter((e) => e.type !== "ceo_review_started").map(at));
  return (
    events
      .filter((e) => e.type === "ceo_review_started" && at(e) > finished && now - at(e) < REVIEW_LOCK_MS)
      .sort((a, b) => at(a) - at(b) || a.id.localeCompare(b.id))[0]?.id ?? null
  );
}

// One line per task result, for the CEO's prompt and page.
export function taskResultText(result: unknown, max = 300): string {
  const r = result as { summary?: unknown; reason?: unknown } | null;
  const text = String(r?.summary ?? r?.reason ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// What a finished task actually delivered (the report, or its data), so the CEO judges the
// work itself and not only its one-line summary.
export function deliverableText(data: unknown, max = 2500): string {
  if (!data || typeof data !== "object") return "";
  const { report } = data as { report?: unknown };
  const text = typeof report === "string" && report.trim() ? report.trim() : JSON.stringify(data);
  if (text === "{}" || text === "[]") return "";
  return text.length > max ? `${text.slice(0, max)}\n[cut here; the full version is saved]` : text;
}

export type DepartmentLoad = { agent: string; done: number; failed: number; open: number; awaiting: number; reason: string | null };

// Where the company is lagging, worst first: failed work, then work waiting on the founder.
// `tasks` newest first, so `reason` is the latest failure.
export function departmentLoads(tasks: { agent: string; status: string; result?: unknown }[]): DepartmentLoad[] {
  const byAgent = new Map<string, DepartmentLoad>();
  for (const t of tasks) {
    const d = byAgent.get(t.agent) ?? { agent: t.agent, done: 0, failed: 0, open: 0, awaiting: 0, reason: null };
    if (t.status === "done") d.done++;
    else if (t.status === "failed") {
      d.failed++;
      d.reason ??= taskResultText(t.result, 160) || null;
    } else if (t.status === "needs_approval") d.awaiting++;
    else d.open++;
    byAgent.set(t.agent, d);
  }
  return [...byAgent.values()].sort((a, b) => b.failed - a.failed || b.awaiting - a.awaiting || b.open - a.open);
}

// Pure decisions for marketing bot handoffs and CEO replanning, kept free of
// I/O so lib/agents/handoff.check.mjs can test them directly.

// A handoff chain stops after this many hops: intel -> seo -> creative, then no further.
export const MAX_HANDOFF_HOPS = 2;
// A struggling objective is replanned at most this many times.
export const MAX_REPLANS = 2;

// How many handoffs led to this task: the "[handoff:N]" marker a handoff task's
// description starts with (works on every DB, no column needed). 0 for a planned task.
export function handoffHop(description: string | null | undefined): number {
  // Only the leading marker counts (after an optional "[bot:x]" tag), so text quoted
  // further into a description can't change the hop count.
  const n = Number(description?.match(/^(?:\[bot:[a-z_]+\]\s*)?\[handoff:(\d+)\]/)?.[1]);
  return Number.isFinite(n) ? n : 0;
}

// The first target that can actually work (a known bot with tools, not switched
// off), or null when none can or the chain is already MAX_HANDOFF_HOPS long.
export function pickHandoffTarget(
  targets: readonly string[],
  workable: ReadonlySet<string>,
  disabled: ReadonlySet<string>,
  hop: number,
): string | null {
  if (hop >= MAX_HANDOFF_HOPS) return null;
  return targets.find((t) => workable.has(t) && !disabled.has(t)) ?? null;
}

// A tool that reports nothing changed (e.g. a monitor re-check) has nothing to hand on,
// and a measuring tool (handoff: false) made a report for the founder, not work for the next bot.
export function worthHandingOff(data: unknown): boolean {
  const d = data as { changed?: unknown; handoff?: unknown } | null;
  return d?.changed !== false && d?.handoff !== false;
}

export function replanAllowed(priorReplans: number): boolean {
  return priorReplans < MAX_REPLANS;
}

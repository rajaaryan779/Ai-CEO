// Pure TypeScript session rotation & context compaction helpers.
// Zero `@/` imports so it runs directly in Node *.check.mjs tests and Next.js runtime.
import { z } from "zod";

export const MAX_SESSION_TOKENS = 12_000;
export const MAX_SESSION_TURNS = 24;
export const VERBATIM_CARRYOVER_TURNS = 4; // 4 user+assistant pairs = up to 8 messages

export const CompactedSummarySchema = z.object({
  decisions: z.array(z.string()).max(12).default([]),
  key_facts: z.array(z.string()).max(15).default([]),
  active_tasks: z.array(z.string()).max(10).default([]),
  user_preferences: z.array(z.string()).max(10).default([]),
  next_steps: z.array(z.string()).max(8).default([]),
});

export type CompactedSummary = z.infer<typeof CompactedSummarySchema> & {
  rotation_depth: number;
  distilled_at: string;
  source_session_id: string;
};

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4) + 4;
}

export function shouldRotateSession(
  session: { turn_count: number; estimated_tokens: number },
  incomingTokens = 0,
): boolean {
  return (
    session.turn_count >= MAX_SESSION_TURNS ||
    session.estimated_tokens + incomingTokens >= MAX_SESSION_TOKENS
  );
}

export function formatCompactedMemory(summary: CompactedSummary | Record<string, unknown> | null | undefined): string {
  if (!summary || typeof summary !== "object") return "";
  const s = summary as Partial<CompactedSummary>;
  const lines: string[] = [
    `[COMPACTED PRIOR SESSION MEMORY${typeof s.rotation_depth === "number" ? ` (Depth #${s.rotation_depth})` : ""}]`,
  ];
  if (Array.isArray(s.decisions) && s.decisions.length) {
    lines.push(`Decisions: ${s.decisions.join(" | ")}`);
  }
  if (Array.isArray(s.key_facts) && s.key_facts.length) {
    lines.push(`Key Facts: ${s.key_facts.join(" | ")}`);
  }
  if (Array.isArray(s.active_tasks) && s.active_tasks.length) {
    lines.push(`Active Tasks: ${s.active_tasks.join(" | ")}`);
  }
  if (Array.isArray(s.user_preferences) && s.user_preferences.length) {
    lines.push(`User Preferences: ${s.user_preferences.join(" | ")}`);
  }
  if (Array.isArray(s.next_steps) && s.next_steps.length) {
    lines.push(`Next Steps: ${s.next_steps.join(" | ")}`);
  }
  return lines.length > 1 ? lines.join("\n") : "";
}

export function extractiveFallbackSummary(
  prior: Partial<CompactedSummary> | Record<string, unknown> | null | undefined,
  messages: Array<{ role: string; content: string }>,
  sourceSessionId: string,
): CompactedSummary {
  const prev = (prior && typeof prior === "object" ? prior : {}) as Partial<CompactedSummary>;
  const recentSnippets = messages
    .slice(-10)
    .map((m) => `${m.role === "user" ? "Founder" : "Agent"}: ${m.content.replace(/\s+/g, " ").trim().slice(0, 160)}`);

  const prevFacts = Array.isArray(prev.key_facts) ? prev.key_facts : [];
  const mergedFacts = [...prevFacts, ...recentSnippets].slice(-15);

  return {
    decisions: Array.isArray(prev.decisions) ? prev.decisions.slice(-12) : [],
    key_facts: mergedFacts,
    active_tasks: Array.isArray(prev.active_tasks) ? prev.active_tasks.slice(-10) : [],
    user_preferences: Array.isArray(prev.user_preferences) ? prev.user_preferences.slice(-10) : [],
    next_steps: Array.isArray(prev.next_steps) ? prev.next_steps.slice(-8) : [],
    rotation_depth: (typeof prev.rotation_depth === "number" ? prev.rotation_depth : 0) + 1,
    distilled_at: new Date().toISOString(),
    source_session_id: sourceSessionId,
  };
}

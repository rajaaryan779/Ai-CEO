export type RuleAction = "allow" | "deny" | "require_approval";
export type Rule = { rule: string; scope: string; action: RuleAction; limits?: Record<string, unknown> | null };
export type PolicyDecision = { decision: RuleAction; reason: string };
// `public` marks tools that put words in front of people outside the company;
// `text` is the draft they would publish (loaded by check.ts from content_items).
export type PolicyAction = {
  agent: string;
  tool: string;
  params: Record<string, unknown>;
  public?: boolean;
  text?: string;
  // Set for a tool from a connected MCP server: the founder's permission for it.
  mcp?: { permission: "approval" | "allowed" | "blocked" };
};

// Scopes: "*" (or legacy "tool:*") = every action, "agent:<department>" = everything
// one department does, "tool:<name>" = one tool wherever it's used, "public" = any
// tool marked public in the registry.
export function matchesScope(scope: string, agent: string, tool: string, isPublic = false) {
  if (scope === "*" || scope === "tool:*") return true;
  if (scope === "public") return isPublic;
  if (scope.startsWith("agent:")) return scope.slice("agent:".length) === agent;
  if (scope.startsWith("tool:")) return scope.slice("tool:".length) === tool;
  return false;
}

// Banned phrases found in the text: case-insensitive, whole words only.
export function bannedPhrasesIn(limits: Record<string, unknown> | null | undefined, text: string | undefined) {
  const phrases = limits?.banned_phrases;
  if (!Array.isArray(phrases) || text === undefined) return [];
  return phrases
    .filter((p): p is string => typeof p === "string" && p.trim() !== "")
    .filter((p) => {
      const pattern = p.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").test(text);
    });
}

// A rule with no limits always applies ("Legal must always ask me"); with limits,
// only when one is exceeded. ponytail: limits only understand amount_usd,
// recipients and banned phrases; extend as real tools add shapes.
function limitsHit(limits: Record<string, unknown> | null | undefined, action: PolicyAction) {
  const { params } = action;
  const maxAmount = limits?.max_amount_usd as number | undefined;
  const maxRecipients = limits?.max_recipients_per_day as number | undefined;
  const banned = Array.isArray(limits?.banned_phrases);
  if (maxAmount === undefined && maxRecipients === undefined && !banned) return true;
  if (maxAmount !== undefined && typeof params.amount_usd === "number" && params.amount_usd > maxAmount) return true;
  if (maxRecipients !== undefined && Array.isArray(params.recipients) && params.recipients.length > maxRecipients) {
    return true;
  }
  return bannedPhrasesIn(limits, action.text).length > 0;
}

// Block beats ask beats allow. Deleting data is never allowed, whatever the rules say.
export function evaluateRules(rules: Rule[], action: PolicyAction): PolicyDecision {
  if (/delete/i.test(action.tool)) return { decision: "deny", reason: "data deletion is never allowed" };

  const applies = (r: Rule) => matchesScope(r.scope, action.agent, action.tool, action.public) && limitsHit(r.limits, action);
  const reason = (r: Rule) => {
    const found = bannedPhrasesIn(r.limits, action.text);
    return found.length ? `${r.rule} (found: ${found.join(", ")})` : r.rule;
  };
  // A blocked MCP tool never runs, even if a stale plan names it.
  if (action.mcp?.permission === "blocked") return { decision: "deny", reason: "MCP tool is blocked" };
  const blocked = rules.find((r) => r.action === "deny" && applies(r));
  if (blocked) return { decision: "deny", reason: reason(blocked) };
  // An MCP tool waits for the founder until marked allowed; allowed still meets every rule.
  if (action.mcp && action.mcp.permission !== "allowed") {
    return { decision: "require_approval", reason: "MCP tool needs your approval" };
  }
  const held = rules.find((r) => r.action === "require_approval" && applies(r));
  if (held) return { decision: "require_approval", reason: reason(held) };
  // Words that leave the company wait for the founder even when no rule was set up;
  // only an "allow" rule the founder wrote for them lifts that.
  if (action.public && !rules.some((r) => r.action === "allow" && applies(r))) {
    return { decision: "require_approval", reason: "publishing needs your approval" };
  }
  return { decision: "allow", reason: "no rule applies" };
}

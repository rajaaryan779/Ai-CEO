import { getSupabase } from "@/lib/supabase/server";
import { evaluateRules, type PolicyDecision, type Rule } from "@/lib/policy/rules";
import { PUBLIC_TOOLS } from "@/lib/policy/scopes";
import { textOfArgs, type McpPermission } from "@/lib/mcp/names";
import { validateClaims, type ClaimRecord } from "@/lib/marketing/claims";

export type { PolicyDecision };

const NEXT_STATUS = { deny: "blocked", require_approval: "in_review", allow: "approved" } as const;

// The rules check, plus the publish gate (docs/departments/marketing.md §7) for
// public tools: the draft text comes from content_items so banned phrases are
// caught before a human ever sees it, and every gate result is a publish_gate event.
// `mcp` is set for a tool from a connected MCP server: its permission, and whether
// the founder marked the server "can publish" (then its text arguments are checked).
export async function checkPolicy(
  businessId: string,
  agent: string,
  tool: string,
  params: Record<string, unknown>,
  taskId?: string,
  mcp?: { permission: McpPermission; publishes: boolean },
): Promise<PolicyDecision> {
  const supabase = getSupabase();
  const { data: policies } = await supabase
    .from("policies")
    .select("rule, scope, action, limits")
    .eq("business_id", businessId);

  const isPublic = PUBLIC_TOOLS.has(tool) || mcp?.publishes === true;
  const contentId = !mcp && typeof params.content_id === "string" ? params.content_id : null;
  const { data: item } = contentId
    ? await supabase
        .from("content_items")
        .select("id, title, body")
        .eq("id", contentId)
        .eq("business_id", businessId)
        .maybeSingle()
    : { data: null };
  const text = item ? `${item.title}\n${item.body}` : mcp ? textOfArgs(params) : undefined;

  // A public tool whose words can't be read can't be checked, so it never goes out.
  let decision: PolicyDecision =
    isPublic && !item && !mcp
      ? { decision: "deny", reason: "no saved draft to check before publishing" }
      : evaluateRules((policies ?? []) as Rule[], {
          agent,
          tool,
          params,
          public: isPublic,
          text,
          mcp: mcp && { permission: mcp.permission },
        });

  // Enforce Claims Library substantiation when the business has registered claims.
  if (isPublic && text && decision.decision !== "deny") {
    const { data: claims } = await supabase
      .from("claims_library")
      .select("id, claim_text, metric_value, status, expires_at")
      .eq("business_id", businessId);
    if (claims && claims.length > 0) {
      const check = validateClaims(text, claims as ClaimRecord[]);
      if (!check.ok) {
        const parts: string[] = [];
        if (check.ungrounded.length) parts.push(`ungrounded claims: ${check.ungrounded.join(", ")}`);
        if (check.expired.length) parts.push(`expired claims: ${check.expired.join(", ")}`);
        decision = { decision: "deny", reason: `publish gate blocked (${parts.join("; ")})` };
      }
    }
  }
  if (!isPublic) return decision;

  const gate = {
    tool,
    content_id: contentId,
    passed: decision.decision !== "deny",
    decision: decision.decision,
    reasons: [decision.reason],
  };
  await supabase.from("events").insert({
    business_id: businessId,
    task_id: taskId ?? null,
    agent,
    type: "publish_gate",
    payload: gate,
  });
  if (item) {
    await supabase
      .from("content_items")
      .update({ status: NEXT_STATUS[decision.decision], gate })
      .eq("id", item.id);
  }
  return decision;
}

import { getSupabase } from "@/lib/supabase/server";
import { ROSTER } from "@/lib/agents/roster";
import { MARKETING_BOTS } from "@/lib/marketing/bots";

export type ResolvedAgentChat = {
  agentKey: string;
  agent: string;
  botId: string | null;
  displayName: string;
  roleSummary: string;
  systemPrompt: string;
  canDelegateToBots: boolean;
};

export async function resolveAgentChat(businessId: string, rawKey: string): Promise<ResolvedAgentChat | null> {
  const agentKey = decodeURIComponent(rawKey).trim();
  const supabase = getSupabase();

  if (agentKey.startsWith("marketing:")) {
    const botId = agentKey.slice("marketing:".length);
    const def = MARKETING_BOTS.find((b) => b.id === botId);
    if (!def) return null;

    const { data: cfg } = await supabase
      .from("marketing_bot_configs")
      .select("display_name, title, role_summary, system_prompt_override")
      .eq("business_id", businessId)
      .eq("bot_id", botId)
      .maybeSingle();

    const displayName = (cfg?.display_name as string) || def.name;
    const roleSummary = (cfg?.role_summary as string) || def.roleSummary;
    const override = (cfg?.system_prompt_override as string | null)?.trim();

    return {
      agentKey,
      agent: "marketing",
      botId,
      displayName,
      roleSummary,
      systemPrompt: [
        `You are ${displayName} (${(cfg?.title as string) || def.title}) in the Marketing department.`,
        `Role: ${roleSummary}`,
        `Default tools: ${def.defaultTools.join(", ")}.`,
        override ? `Custom instructions: ${override}` : "",
        "Answer the founder concisely, grounded in facts and your marketing role. If asked to do work, confirm what you will execute.",
      ]
        .filter(Boolean)
        .join("\n"),
      canDelegateToBots: false,
    };
  }

  const rosterAgent = ROSTER.find((r) => r.id === agentKey);
  if (!rosterAgent) return null;

  const isCeo = rosterAgent.id === "ceo";
  const isMktgHead = rosterAgent.id === "marketing";

  return {
    agentKey,
    agent: rosterAgent.id,
    botId: null,
    displayName: isMktgHead ? "Marketing Head" : isCeo ? "AI CEO" : rosterAgent.name,
    roleSummary: rosterAgent.role,
    systemPrompt: [
      `You are ${isMktgHead ? "the Marketing Head" : isCeo ? "the AI CEO" : rosterAgent.name}.`,
      `Role: ${rosterAgent.role}`,
      isMktgHead
        ? `You oversee the Marketing team (${MARKETING_BOTS.map((b) => b.name).join(", ")}) and report completed work to the AI CEO.`
        : "",
      isCeo
        ? "You turn company goals into prioritized plans across departments (Marketing, Sales, Human) and synthesize department reports."
        : "",
      "Be concise, direct, and grounded in company context.",
    ]
      .filter(Boolean)
      .join("\n"),
    canDelegateToBots: isMktgHead,
  };
}

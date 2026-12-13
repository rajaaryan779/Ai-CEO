import { getSupabase } from "@/lib/supabase/server";
import { ROSTER } from "@/lib/agents/roster";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { botSkill } from "@/lib/marketing/bot-skills";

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
        botSkill(botId) ? `Your skill file:\n${botSkill(botId)}` : "",
        "Answer the founder concisely, grounded in facts and your marketing role. In chat you can discuss and use any live research shown below, " +
          "but you cannot run your tools or save anything: if the founder wants work done, say which tool you would run and ask them to send it in Delegate mode. Never claim you have started or finished work you have not.",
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

// Chat can't run tools, but models sometimes answer with a bare tool call such as
// {"tool":"web_search","arguments":{...}}. Turn that into a plain, honest reply.
export function normalizeChatReply(reply: string): string {
  const body = reply.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  if (!body.startsWith("{") || !body.endsWith("}")) return reply;
  let call: unknown;
  try {
    call = JSON.parse(body);
  } catch {
    return reply;
  }
  if (!call || typeof call !== "object") return reply;
  const { tool, arguments: args, params } = call as { tool?: unknown; arguments?: unknown; params?: unknown };
  if (typeof tool !== "string" || !tool) return reply;
  const input = args ?? params;
  const inputs =
    input && typeof input === "object"
      ? Object.entries(input as Record<string, unknown>)
          .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
          .join("; ")
      : "";
  return (
    `I'd use **${tool}** for this${inputs ? ` (${inputs})` : ""}, but I can't run tools from chat. ` +
    `Switch to **Delegate Task** and send the same request, and I'll run it and save the result.`
  );
}

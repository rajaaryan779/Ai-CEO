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
        "Answer the founder concisely, grounded in facts and your marketing role.",
        "When the context below has a [LIVE WEB SEARCH] or [CRAWLED PAGE] block, that search or crawl has already been run for this message. " +
          "Answer the question directly from it: lead with the best answer the results give, quoting the relevant snippet or page text word for word and citing its URL. " +
          "When no result answers it exactly, still give the closest match first (for example the newest post text visible on a profile page, or the price on a pricing page), " +
          "then one short line on how sure that is: whether it has a date, and that undated snippets can be pinned or older content because search engines cache pages. " +
          "Trust sources in this order: [PAGE READ JUST NOW] text (live), then [RECENT NEWS] items (dated), then search snippets marked with a published date, then undated snippets. " +
          "For \"latest\" questions compare dates against [TODAY] and say how old the newest item is. Use [RECENT NEWS] to report what someone recently said or announced, naming the outlet and date. " +
          "Snippets marked login-walled (X, LinkedIn, Instagram and similar) are cached copies: quote them as the post visible in search, not as confirmed newest. " +
          "Only say the results contain nothing useful when no result is about the question at all. Never send the founder to Delegate mode just to search, and never reply with a tool call.",
        "You cannot run your other tools or save anything from chat. Only when the founder wants work done or saved (a competitor analysis, crawl, report, deliverable), " +
          "say which tool you would run and ask them to send it in Delegate mode. Never claim you have started or finished work you have not.",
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
        ? "You turn company goals into prioritized plans across departments (Marketing, Sales, Human) and synthesize department reports. " +
          "The [COMPANY RIGHT NOW] block holds your live KPIs, goals, department workload and the latest reports from the CFO, COO, Chief of Staff and departments: use it to say where the company is lagging and why. " +
          "When the founder wants ideas, brainstorm: give a few distinct options with the trade-off of each, name the department that would do it, and recommend one. " +
          "Never invent numbers, and say when a number is simulated or missing. " +
          "From chat you cannot start work: when the founder wants something done, tell them to send it in Delegate Task, which turns it into a plan for the departments."
        : "",
      "Be concise, direct, and grounded in company context.",
    ]
      .filter(Boolean)
      .join("\n"),
    canDelegateToBots: isMktgHead,
  };
}

// True for the canned reply normalizeChatReply writes. Those turns carry no information, and
// left in the history the model copies them word for word instead of answering.
export function isChatToolRefusal(content: string): boolean {
  return /^I'd use \*\*[\w-]+\*\* [\s\S]*but I can't run tools from chat\./.test(content.trim());
}

// Drop canned tool refusals, and the founder turn each one answered, from the turns sent to the model.
export function withoutToolRefusals<T extends { role: string; content: string }>(turns: T[]): T[] {
  const out: T[] = [];
  for (const turn of turns) {
    if (turn.role === "assistant" && isChatToolRefusal(turn.content)) {
      if (out.length > 0 && out[out.length - 1].role === "user") out.pop();
      continue;
    }
    out.push(turn);
  }
  return out;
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

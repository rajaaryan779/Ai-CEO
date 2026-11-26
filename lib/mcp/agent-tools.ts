import { getSupabase } from "@/lib/supabase/server";
import type { ToolCtx } from "@/lib/agents/registry";
import { callTool, type McpServer } from "@/lib/mcp/client";
import { mcpToolName, paramSummary, resultSummary, servesDepartment, type McpPermission } from "@/lib/mcp/names";

export type AgentMcpTool = {
  name: string; // mcp__<server>__<tool>
  tool: string;
  server: McpServer & { departments: string[]; publishes: boolean };
  description: string;
  params: string;
  permission: McpPermission;
  publishes: boolean;
};

// Every tool of the business's working (status ok) MCP servers assigned to this
// department or to all, blocked ones included so the policy can still deny them.
export async function mcpToolsFor(businessId: string, department: string) {
  const { data } = await getSupabase()
    .from("mcp_servers")
    .select("*, mcp_tools(name, description, input_schema, permission)")
    .eq("business_id", businessId)
    .eq("status", "ok");
  const tools = new Map<string, AgentMcpTool>();
  for (const s of data ?? []) {
    if (!servesDepartment(s.departments ?? [], department)) continue;
    for (const t of (s.mcp_tools ?? []) as { name: string; description: string; input_schema: unknown; permission: McpPermission }[]) {
      const name = mcpToolName(s.name, t.name);
      tools.set(name, {
        name,
        tool: t.name,
        server: s,
        description: t.description.replace(/\s+/g, " ").slice(0, 200),
        params: paramSummary(t.input_schema),
        permission: t.permission,
        publishes: s.publishes,
      });
    }
  }
  return tools;
}

// Runs the tool on its server and logs an mcp_call event (no params, no secrets).
export async function runMcpTool(t: AgentMcpTool, params: Record<string, unknown>, ctx: ToolCtx, agent: string) {
  const log = (payload: Record<string, unknown>) =>
    getSupabase()
      .from("events")
      .insert({
        business_id: ctx.businessId,
        task_id: ctx.taskId,
        agent,
        type: "mcp_call",
        payload: { server: t.server.name, tool: t.tool, ...payload },
      });
  let result: Awaited<ReturnType<typeof callTool>>;
  try {
    result = await callTool(t.server, t.tool, params);
  } catch (err) {
    await log({ ok: false, summary: (err as Error).message.slice(0, 300) });
    throw err;
  }
  const summary = resultSummary(result.content);
  await log({ ok: !result.isError, summary });
  if (result.isError) throw new Error(`${t.name} returned an error: ${summary}`);
  return { status: "ok" as const, summary: `${t.name}: ${summary}`, data: { server: t.server.name, tool: t.tool, content: result.content } };
}

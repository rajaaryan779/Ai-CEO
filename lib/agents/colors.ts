// One colour per department: the CEO's
// goal splits into these colours on the task board, feed, approvals and
// Agents page. Colours are for dots and bars only; text stays ink for contrast.
export const AGENT_COLOR: Record<string, string> = {
  ceo: "#ef4444",
  cfo: "#f87171",
  coo: "#fb923c",
  chief_of_staff: "#fca5a5",
  marketing: "#ec4899",
  sales: "#f59e0b",
  human: "#64748b",
};

export const agentColor = (agent: string | null | undefined) => AGENT_COLOR[agent ?? ""] ?? "#94a3b8";

const LABEL: Record<string, string> = {
  ceo: "CEO",
  cfo: "CFO",
  coo: "COO",
  chief_of_staff: "Chief of Staff",
};

export const agentLabel = (agent: string | null | undefined) =>
  !agent ? "System" : (LABEL[agent] ?? agent.charAt(0).toUpperCase() + agent.slice(1).replaceAll("_", " "));

import { DEPARTMENT_IDS, departmentDef } from "@/lib/agents/registry";

export const OTHER_AGENTS = [
  { id: "ceo", name: "CEO" },
  { id: "cfo", name: "CFO" },
  { id: "coo", name: "COO" },
  { id: "chief_of_staff", name: "Chief of Staff" },
];

// Every agent that makes model calls, for per-agent budgets.
export const BUDGET_AGENTS = [
  ...OTHER_AGENTS,
  ...DEPARTMENT_IDS.map((id) => ({ id, name: departmentDef(id).name })),
];

const TOOL_OWNER = new Map(
  DEPARTMENT_IDS.flatMap((id) => Object.keys(departmentDef(id).tools).map((tool) => [tool, id] as const)),
);

// Tools that put words in front of people outside the company (registry `public: true`).
export const PUBLIC_TOOLS = new Set(
  DEPARTMENT_IDS.flatMap((id) =>
    Object.entries(departmentDef(id).tools)
      .filter(([, t]) => t.public)
      .map(([tool]) => tool),
  ),
);

// Tools that only read and report (registry `reportOnly: true`), see lib/agents/after-run.ts.
export const REPORT_ONLY_TOOLS = new Set(
  DEPARTMENT_IDS.flatMap((id) =>
    Object.entries(departmentDef(id).tools)
      .filter(([, t]) => t.reportOnly)
      .map(([tool]) => tool),
  ),
);

// What a rule can apply to: everyone, public content, one department, or one tool.
export const SCOPE_GROUPS = [
  { label: "Everyone", options: [{ value: "*", label: "Every agent and tool" }] },
  { label: "Public content", options: [{ value: "public", label: "Anything published outside the company" }] },
  {
    label: "A whole department",
    options: DEPARTMENT_IDS.map((id) => ({ value: `agent:${id}`, label: departmentDef(id).name })),
  },
  ...DEPARTMENT_IDS.map((id) => ({
    label: `${departmentDef(id).name} tools`,
    options: Object.keys(departmentDef(id).tools).map((tool) => ({ value: `tool:${tool}`, label: tool })),
  })),
];

export function isValidScope(scope: string) {
  if (scope === "*" || scope === "public") return true;
  if (scope.startsWith("agent:")) return (DEPARTMENT_IDS as string[]).includes(scope.slice("agent:".length));
  if (scope.startsWith("tool:")) return TOOL_OWNER.has(scope.slice("tool:".length));
  return false;
}

export function scopeLabel(scope: string) {
  if (scope === "*" || scope === "tool:*") return "Everyone";
  if (scope === "public") return "Public content";
  if (/delete/i.test(scope)) return "Any delete action (always blocked)";
  if (scope.startsWith("agent:")) {
    const id = scope.slice("agent:".length);
    return (DEPARTMENT_IDS as string[]).includes(id) ? departmentDef(id as (typeof DEPARTMENT_IDS)[number]).name : id;
  }
  if (scope.startsWith("tool:")) {
    const tool = scope.slice("tool:".length);
    const owner = TOOL_OWNER.get(tool);
    return owner ? `${tool} (${departmentDef(owner).name})` : `${tool} (no such tool)`;
  }
  return scope;
}

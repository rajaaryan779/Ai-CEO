// Pure helpers for MCP tools (no imports, so names.check.mjs runs them in plain node).

export type McpPermission = "approval" | "allowed" | "blocked";

const PREFIX = "mcp__";

// A server serves the departments listed on it, or every department with "*".
export const servesDepartment = (departments: string[], department: string) =>
  departments.includes("*") || departments.includes(department);

// Server names are slugs without underscores, so the name always splits cleanly.
export const mcpToolName = (server: string, tool: string) => `${PREFIX}${server}__${tool}`;

export function parseMcpToolName(name: string): { server: string; tool: string } | null {
  if (!name.startsWith(PREFIX)) return null;
  const rest = name.slice(PREFIX.length);
  const cut = rest.indexOf("__");
  if (cut < 1 || cut === rest.length - 2) return null;
  return { server: rest.slice(0, cut), tool: rest.slice(cut + 2) };
}

type JsonSchema = { type?: unknown; properties?: Record<string, { type?: unknown; enum?: unknown[] }>; required?: unknown };

// "{text: string, count?: number}" from a tool's JSON Schema, for the agent's prompt.
export function paramSummary(schema: unknown): string {
  const s = (schema ?? {}) as JsonSchema;
  const props = s.properties && typeof s.properties === "object" ? s.properties : {};
  const required = new Set(Array.isArray(s.required) ? s.required : []);
  const parts = Object.entries(props).map(([key, p]) => {
    const type = Array.isArray(p?.enum)
      ? p.enum.map((v) => JSON.stringify(v)).join(" | ")
      : Array.isArray(p?.type)
        ? p.type.join(" | ")
        : typeof p?.type === "string"
          ? p.type
          : "any";
    return `${key}${required.has(key) ? "" : "?"}: ${type}`;
  });
  return `{${parts.join(", ")}}`;
}

// What the publish check reads for an MCP tool that can publish: its string arguments.
export function textOfArgs(params: Record<string, unknown>): string {
  return Object.values(params)
    .filter((v): v is string => typeof v === "string")
    .join("\n");
}

// A short, safe summary of a tool result for events: text only, capped.
export function resultSummary(content: unknown, max = 300): string {
  const text = Array.isArray(content)
    ? content
        .map((c) => (c && typeof c === "object" && "text" in c && typeof c.text === "string" ? c.text : `[${(c as { type?: string })?.type ?? "item"}]`))
        .join(" ")
    : "";
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
}

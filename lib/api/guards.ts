// Pure guards for API routes (task actions, id checks). No `@/` imports so
// guards.check.mjs can load it directly.
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (id: unknown): id is string => typeof id === "string" && UUID_RE.test(id);

// null when the task may proceed, otherwise the HTTP status and message to return.
export function taskGate(task: { status: string } | null | undefined, required: string) {
  if (!task) return { status: 404, error: "task not found" };
  if (task.status !== required) return { status: 409, error: `task is ${task.status}, not ${required}` };
  return null;
}

// The request body when it is a JSON object, else {} so schema checks report the
// missing fields instead of zod's raw "expected object, received null".
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

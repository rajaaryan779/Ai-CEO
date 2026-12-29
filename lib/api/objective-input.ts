// Pure validation for POST /api/objectives, so bad input gets a 400 with a clear
// message instead of a raw Postgres error. No `@/` imports (see objective-input.check.mjs).
export type ObjectiveInput = { text: string; target_metric: string; target_value: number; deadline?: string };

export function parseObjectiveInput(body: unknown): { ok: true; value: ObjectiveInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "body must be a JSON object" };
  const { text, target_metric, target_value, deadline } = body as Record<string, unknown>;
  if (typeof text !== "string" || !text.trim() || typeof target_metric !== "string" || !target_metric.trim() || target_value == null) {
    return { ok: false, error: "text, target_metric and target_value are required" };
  }
  const value = typeof target_value === "string" && target_value.trim() ? Number(target_value) : target_value;
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, error: "target_value must be a number" };
  if (deadline != null && deadline !== "" && (typeof deadline !== "string" || Number.isNaN(Date.parse(deadline)))) {
    return { ok: false, error: "deadline must be a date, e.g. 2027-03-31" };
  }
  return {
    ok: true,
    value: { text, target_metric, target_value: value, ...(typeof deadline === "string" && deadline ? { deadline } : {}) },
  };
}

// Work that can outlast a web request. Pure, so plain node can test it.
export type Job =
  | { kind: "objective"; objectiveId: string; taskIds: string[] }
  | { kind: "task"; taskId: string }
  | { kind: "approve"; taskId: string }
  | { kind: "executives"; ids: string[] }
  | { kind: "lessons" }
  | { kind: "chosen_tool"; taskId: string; tool: string; params: Record<string, unknown> }
  | { kind: "task_ended"; taskId: string }
  | { kind: "ceo_review"; objectiveId: string; note: string }
  | { kind: "monitor"; businessId: string; trigger: "manual" | "scheduled" };

const EXECUTIVES = new Set(["cfo", "coo", "chief_of_staff", "marketing"]);
const id = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v);

// The background function accepts nothing but these shapes.
export function parseJob(input: unknown): Job | null {
  if (!input || typeof input !== "object") return null;
  const j = input as Record<string, unknown>;
  switch (j.kind) {
    case "objective":
      return id(j.objectiveId) && Array.isArray(j.taskIds) && j.taskIds.length <= 50 && j.taskIds.every(id)
        ? { kind: "objective", objectiveId: j.objectiveId, taskIds: j.taskIds as string[] }
        : null;
    case "task":
    case "approve":
    case "task_ended":
      return id(j.taskId) ? { kind: j.kind, taskId: j.taskId } : null;
    case "executives":
      return Array.isArray(j.ids) && j.ids.length > 0 && j.ids.length <= 4 && j.ids.every((v) => EXECUTIVES.has(v as string))
        ? { kind: "executives", ids: j.ids as string[] }
        : null;
    case "lessons":
      return { kind: "lessons" };
    case "chosen_tool":
      return id(j.taskId) && typeof j.tool === "string" && /^[a-z_]{1,64}$/.test(j.tool) && j.params && typeof j.params === "object" && !Array.isArray(j.params)
        ? { kind: "chosen_tool", taskId: j.taskId, tool: j.tool, params: j.params as Record<string, unknown> }
        : null;
    case "ceo_review":
      return id(j.objectiveId) && typeof j.note === "string" && j.note.length <= 2000 ? { kind: "ceo_review", objectiveId: j.objectiveId, note: j.note } : null;
    case "monitor":
      return id(j.businessId) && (j.trigger === "manual" || j.trigger === "scheduled") ? { kind: "monitor", businessId: j.businessId, trigger: j.trigger } : null;
    default:
      return null;
  }
}

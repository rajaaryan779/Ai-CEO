export type KnowledgeScope = "department_only" | "global_and_department" | "global_only";

export function normalizeKnowledgeScope(scope: unknown): KnowledgeScope {
  if (scope === "department_only" || scope === "global_and_department" || scope === "global_only") {
    return scope;
  }
  return "global_and_department";
}

// One chunker for the whole app (lib/knowledge/chunk.ts).
export { chunkDocument } from "../knowledge/chunk.ts";

export type KnowledgeScope = "department_only" | "global_and_department" | "global_only";

export function normalizeKnowledgeScope(scope: unknown): KnowledgeScope {
  if (scope === "department_only" || scope === "global_and_department" || scope === "global_only") {
    return scope;
  }
  return "global_and_department";
}

/**
 * Splits a document into overlapping RAG chunks, preferring paragraph boundaries.
 */
export function chunkDocument(raw: string, maxChars = 1000, overlap = 120): string[] {
  const clean = raw.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const paragraphs = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < para.length; i += Math.max(1, maxChars - overlap)) {
        chunks.push(para.slice(i, i + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      chunks.push(current);
      const tail = overlap > 0 && current.length > overlap ? current.slice(-overlap) : "";
      current = tail ? `${tail}\n\n${para}` : para;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

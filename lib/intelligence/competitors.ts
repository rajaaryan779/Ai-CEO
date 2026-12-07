import { createHash } from "node:crypto";

/**
 * Deterministic SHA-256 hash of normalized text for competitor snapshot diffing.
 */
export function contentSha256(content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

export function hasContentChanged(
  previousHash: string | null | undefined,
  nextContent: string,
): { changed: boolean; hash: string } {
  const hash = contentSha256(nextContent);
  return {
    changed: !previousHash || previousHash !== hash,
    hash,
  };
}

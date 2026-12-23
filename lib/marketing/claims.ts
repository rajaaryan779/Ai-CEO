export type ClaimRecord = {
  id?: string;
  claim_text: string;
  metric_value?: string | null;
  status?: "active" | "retired";
  expires_at?: string | null;
};

export type ClaimValidationResult = {
  ok: boolean;
  ungrounded: string[];
  expired: string[];
};

const CLAIM_PATTERNS = [
  /(?:₹|\bRs\.?|\bINR)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:lakhs?|crores?|k|m))?/gi,
  /\$\d[\d,]*(?:\.\d+)?[kmbKMB]?/g,
  /\b\d+(?:\.\d+)?%/g,
  /\b\d+(?:\.\d+)?x\b/gi,
  /\b\d+\s+(?:days?|weeks?|months?|years?|hours?|minutes?)\b/gi,
  // Invented traction: "40 hospital customers", "500+ clinicians".
  /\b\d[\d,]*\+?\s+(?:[a-z]+\s+)?(?:customers?|clients?|hospitals?|clinics?|users?|doctors?|clinicians?|companies)\b/gi,
];

function norm(s: string): string {
  return s.toLowerCase().replace(/,/g, "").replace(/\s+/g, " ").trim();
}

export function extractQuantitativeAssertions(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const pattern of CLAIM_PATTERNS) {
    for (const m of text.matchAll(pattern)) {
      const raw = m[0].trim();
      const key = norm(raw);
      if (!seen.has(key)) {
        seen.add(key);
        found.push(raw);
      }
    }
  }
  return found;
}

function claimMatches(claim: ClaimRecord, assertionNorm: string): boolean {
  const hay = `${norm(claim.claim_text)} ${norm(claim.metric_value ?? "")}`;
  // A whole number only: "5%" is not backed by a claim that says "25%".
  for (let i = hay.indexOf(assertionNorm); i >= 0; i = hay.indexOf(assertionNorm, i + 1)) {
    const after = hay.slice(i + assertionNorm.length);
    if (!/[\d.]/.test(hay[i - 1] ?? "") && !/^(?:\d|\.\d)/.test(after)) return true;
  }
  return false;
}

function isExpired(claim: ClaimRecord, now: Date): boolean {
  if (claim.status === "retired") return true;
  if (!claim.expires_at) return false;
  const ts = Date.parse(claim.expires_at);
  return Number.isFinite(ts) && ts < now.getTime();
}

/**
 * Verifies every quantitative/timeframe assertion in customer-facing text
 * against the business's Claims Library.
 */
export function validateClaims(
  text: string,
  approvedClaims: ClaimRecord[],
  now: Date = new Date(),
): ClaimValidationResult {
  const assertions = extractQuantitativeAssertions(text);
  const ungrounded: string[] = [];
  const expired: string[] = [];

  for (const raw of assertions) {
    const key = norm(raw);
    const matching = approvedClaims.filter((c) => claimMatches(c, key));
    if (matching.length === 0) {
      ungrounded.push(raw);
    } else if (!matching.some((c) => !isExpired(c, now))) {
      expired.push(raw);
    }
  }

  return {
    ok: ungrounded.length === 0 && expired.length === 0,
    ungrounded,
    expired,
  };
}

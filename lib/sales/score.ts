// Lead qualification in code (docs/departments/sales.md §3-4): a fit + intent
// score with the reasons behind it, and the consent rule no lead skips.
// The rule comes from the seeded messaging house (teams of 5 to 50 at agencies
// and software companies), the pricing sheet (50 or more users: talk to sales)
// and the Sales playbook (trial teams with 5 or more active users in their first week).
// ponytail: rule is a constant; read it from the playbook's JSON once the founder edits it there.

export type LeadSignals = {
  team_size?: number | null;
  role?: string | null;
  industry?: string | null;
  intent?: string | null; // demo_request | pricing_form | team_trial
  active_users_first_week?: number | null;
};
export type LeadScore = { score: number; reasons: string[] };

export const INTENTS = { demo_request: 25, pricing_form: 20, team_trial: 10 } as const;
const ICP_INDUSTRY = /agenc|software|saas|startup|product|tech|studio|consult/i;
const DECISION_ROLE = /\b(founder|owner|ceo|cto|coo|chief|head|director|vp|vice president|lead|leader|manager|partner|principal)\b/i;

export function scoreLead(s: LeadSignals): LeadScore {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, why: string) => {
    score += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${why}`);
  };

  // Fit, up to 60.
  const size = Number(s.team_size);
  if (!s.team_size || !Number.isFinite(size)) add(0, "team size unknown");
  else if (size >= 5 && size <= 50) add(30, `team of ${size} is in the ideal range (5 to 50)`);
  else if (size > 50) add(25, `team of ${size}: 50 or more users is the talk-to-sales tier`);
  else if (size >= 3) add(10, `team of ${size} is small (the free plan covers 3)`);
  else add(0, `team of ${size} fits the free plan`);

  if (s.industry && ICP_INDUSTRY.test(s.industry)) add(15, `${s.industry} is a target industry (agencies and software teams)`);
  else add(0, s.industry ? `${s.industry} is outside the target industries` : "industry unknown");

  if (s.role && DECISION_ROLE.test(s.role)) add(15, `${s.role} can decide or strongly influence the purchase`);
  else add(0, s.role ? `${s.role} is unlikely to decide the purchase` : "role unknown");

  // Intent, up to 40.
  const intent = s.intent as keyof typeof INTENTS | undefined;
  if (intent && intent in INTENTS) add(INTENTS[intent], `intent: ${intent.replace("_", " ")}`);
  else add(0, "no intent signal yet");

  const active = Number(s.active_users_first_week);
  if (Number.isFinite(active) && active >= 5) add(15, `${active} active users in the first trial week (playbook: 5 or more)`);
  else if (s.active_users_first_week != null) add(0, `${active} active users in the first trial week (playbook wants 5 or more)`);

  return { score: Math.min(100, score), reasons };
}

export const CONSENT_BASES = ["opted_in", "inbound", "customer", "published_work_email"] as const;
export type ConsentBasis = (typeof CONSENT_BASES)[number];
export const CONSENT_LABEL: Record<ConsentBasis, string> = {
  opted_in: "Opted in",
  inbound: "Inbound (they contacted us)",
  customer: "Existing customer",
  published_work_email: "Published work email (needs source URL)",
};

// null when the contact may be added; otherwise why not (§7: never bought or scraped lists).
export function consentRefusal(basis: unknown, sourceUrl?: string | null): string | null {
  if (!CONSENT_BASES.includes(basis as ConsentBasis))
    return `A contact needs a consent basis: ${CONSENT_BASES.join(", ")}. Bought or scraped lists are never allowed.`;
  if (basis === "published_work_email" && !/^https?:\/\/\S+\.\S+/.test(sourceUrl ?? ""))
    return "A published work email needs the source URL of the page it was published on.";
  return null;
}

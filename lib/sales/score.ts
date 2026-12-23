// Lead qualification in code (docs/departments/sales.md §3-4): a fit + intent
// score with the reasons behind it, and the consent rule no lead skips.
// Generic until the founder defines the ideal buyer: a stated need, a stated
// budget and a decision-making role (fit, up to 60), plus buying intent and a
// near-term start (up to 40).
// ponytail: rule is a constant; read it from the Sales playbook once the founder edits it there.

export type LeadSignals = {
  role?: string | null;
  product_type?: string | null; // what they need, in their words
  budget_usd?: number | null;
  launch_within_days?: number | null; // how soon they want to start
  intent?: string | null; // discovery_call | quote_request | demo_view
};
export type LeadScore = { score: number; reasons: string[] };

export const INTENTS = { discovery_call: 25, quote_request: 20, demo_view: 10 } as const;
// Whole words only, so "Coordinator" is not "COO".
const DECISION_ROLE =
  /\b(founder|co-?founder|owner|ceo|cto|coo|cio|cmio|chief|head|director|medical director|administrator|vp|vice president|lead|leader|manager|partner|principal|entrepreneur)\b/i;

export function scoreLead(s: LeadSignals): LeadScore {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, why: string) => {
    score += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${why}`);
  };

  // Fit, up to 60.
  if (s.product_type) add(25, `has a stated need: "${s.product_type}"`);
  else add(0, "what they need is unknown");

  const budget = Number(s.budget_usd);
  if (s.budget_usd == null || !Number.isFinite(budget)) add(0, "budget unknown");
  else if (budget > 0) add(20, `has a budget of $${budget.toLocaleString()}`);
  else add(0, "no budget");

  if (s.role && DECISION_ROLE.test(s.role)) add(15, `${s.role} can decide or strongly influence the purchase`);
  else add(0, s.role ? `${s.role} is unlikely to decide the purchase` : "role unknown");

  // Intent, up to 40.
  const intent = s.intent as keyof typeof INTENTS | undefined;
  if (intent && intent in INTENTS) add(INTENTS[intent], `intent: ${intent.replace("_", " ")}`);
  else add(0, "no intent signal yet");

  const days = Number(s.launch_within_days);
  if (s.launch_within_days != null && Number.isFinite(days) && days <= 90) add(15, `wants to start within ${days} days`);
  else if (s.launch_within_days != null) add(0, `wants to start in ${days} days, no urgency yet`);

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

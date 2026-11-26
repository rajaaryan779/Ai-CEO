// Lead qualification in code (docs/departments/sales.md §3-4): a fit + intent
// score with the reasons behind it, and the consent rule no lead skips.
// The rule comes from OyeLabs' seeded Sales playbook: founders who want an app
// that matches a ready-made solution, with at least the $950 entry budget and a
// launch inside 90 days, who asked for a discovery call or a quote.
// ponytail: rule is a constant; read it from the playbook's JSON once the founder edits it there.

export type LeadSignals = {
  role?: string | null;
  product_type?: string | null; // what they want to build, in their words
  budget_usd?: number | null;
  launch_within_days?: number | null;
  intent?: string | null; // discovery_call | quote_request | demo_view
};
export type LeadScore = { score: number; reasons: string[] };

export const INTENTS = { discovery_call: 25, quote_request: 20, demo_view: 10 } as const;
// Categories with a ready-made OyeLabs solution: the fastest and cheapest to sell.
const READY_SOLUTION =
  /rental|airbnb|turo|booking|taxi|ride|uber|indriver|food|delivery|grocery|doordash|ecommerce|e-commerce|marketplace|amazon|alibaba|creator|onlyfans|patreon|tiktok|short.?video|live.?shopping|whatnot|freelanc|fiverr|upwork|real.?estate|zillow|property|home.?service|taskrabbit|urbanclap|on.?demand|e-?learning|course|udemy|duolingo|dating|tinder|social/i;
// "Lead" and "manager" stay in: the site sells to founders *and* product leaders.
const DECISION_ROLE =
  /\b(founder|co-?founder|owner|ceo|cto|coo|chief|head|director|vp|vice president|lead|leader|manager|partner|principal|entrepreneur)\b/i;
const ENTRY_PRICE_USD = 950;

export function scoreLead(s: LeadSignals): LeadScore {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, why: string) => {
    score += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${why}`);
  };

  // Fit, up to 60.
  if (s.product_type && READY_SOLUTION.test(s.product_type)) add(25, `"${s.product_type}" matches a ready-made OyeLabs solution`);
  else if (s.product_type) add(15, `"${s.product_type}" would be a custom build`);
  else add(0, "what they want to build is unknown");

  const budget = Number(s.budget_usd);
  if (s.budget_usd == null || !Number.isFinite(budget)) add(0, "budget unknown");
  else if (budget >= 5000) add(20, `budget of $${budget.toLocaleString()} covers a customised build`);
  else if (budget >= ENTRY_PRICE_USD) add(15, `budget of $${budget.toLocaleString()} covers a ready-made script (from $${ENTRY_PRICE_USD})`);
  else add(0, `budget of $${budget.toLocaleString()} is below the $${ENTRY_PRICE_USD} entry price`);

  if (s.role && DECISION_ROLE.test(s.role)) add(15, `${s.role} can decide or strongly influence the purchase`);
  else add(0, s.role ? `${s.role} is unlikely to decide the purchase` : "role unknown");

  // Intent, up to 40.
  const intent = s.intent as keyof typeof INTENTS | undefined;
  if (intent && intent in INTENTS) add(INTENTS[intent], `intent: ${intent.replace("_", " ")}`);
  else add(0, "no intent signal yet");

  const days = Number(s.launch_within_days);
  if (s.launch_within_days != null && Number.isFinite(days) && days <= 90) add(15, `wants to launch within ${days} days (our 60/90-day promise)`);
  else if (s.launch_within_days != null) add(0, `wants to launch in ${days} days, no urgency yet`);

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

// Pipeline stages and the evidence each move needs (docs/departments/sales.md §4).
// Pure, so the tool, the Pipeline page's route and stages.check.mjs share it.
// Deals move forward one stage at a time on evidence; any open deal can be
// closed lost with a reason; closed deals never move again.

export const STAGES = ["qualified", "contacted", "conversation", "discovery", "proposal", "closed_won", "closed_lost"] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES = STAGES.slice(0, 5) as readonly Stage[];

export const STAGE_LABEL: Record<Stage, string> = {
  qualified: "Qualified",
  contacted: "Contacted",
  conversation: "Conversation",
  discovery: "Discovery held",
  proposal: "Proposal",
  closed_won: "Closed won",
  closed_lost: "Closed lost",
};

// What has to be true, in the buyer's actions, for a deal to enter each stage.
export const EVIDENCE_NEEDED: Record<Stage, string> = {
  qualified: "Meets the fit rule, has a consent basis and Sales accepted it",
  contacted: "First 1:1 email sent or call logged",
  conversation: "Buyer replied positively or booked a meeting",
  discovery: "Need, decision-maker and timing recorded by a person after the call",
  proposal: "Buyer agreed to review a proposal with a price",
  closed_won: "Signed order or paid subscription id",
  closed_lost: "Lost reason: price, timing, competitor, no decision or no fit",
};

export const LOST_REASONS = ["price", "timing", "competitor", "no_decision", "no_fit"] as const;
export type LostReason = (typeof LOST_REASONS)[number];

export const isStage = (s: unknown): s is Stage => STAGES.includes(s as Stage);
export const isClosed = (s: Stage) => s === "closed_won" || s === "closed_lost";

// The next stage forward, or null once a deal is closed. Proposal goes to closed won.
export function nextStage(stage: Stage): Stage | null {
  if (isClosed(stage)) return null;
  return stage === "proposal" ? "closed_won" : STAGES[STAGES.indexOf(stage) + 1];
}

export type Move = {
  from: Stage;
  to: string;
  evidence?: string | null;
  lostReason?: string | null;
  // "human" for a person on the Pipeline page; an agent id otherwise.
  by: string;
};
export type MoveCheck = { ok: true } | { ok: false; reason: string };

const MIN_EVIDENCE = 10; // a few words, not "ok" or "yes"

export function checkMove({ from, to, evidence, lostReason, by }: Move): MoveCheck {
  const no = (reason: string): MoveCheck => ({ ok: false, reason });
  if (!isStage(to)) return no(`"${to}" is not a stage. Stages are: ${STAGES.join(", ")}.`);
  if (isClosed(from)) return no(`This deal is already ${STAGE_LABEL[from].toLowerCase()}; closed deals do not move.`);
  if (to === from) return no(`The deal is already in ${STAGE_LABEL[to]}.`);

  if (to === "closed_lost") {
    if (!LOST_REASONS.includes(lostReason as LostReason))
      return no("Closing a deal as lost needs a reason: price, timing, competitor, no decision or no fit.");
    return { ok: true };
  }

  const next = nextStage(from);
  if (to !== next)
    return no(`Deals move one stage at a time. From ${STAGE_LABEL[from]} the next stage is ${STAGE_LABEL[next!]}, not ${STAGE_LABEL[to]}.`);

  const text = (evidence ?? "").trim();
  if (text.length < MIN_EVIDENCE)
    return no(`Moving to ${STAGE_LABEL[to]} needs evidence: ${EVIDENCE_NEEDED[to].toLowerCase()}. Write what happened in a sentence.`);
  if (to === "discovery" && by !== "human")
    return no("Only a person can record a discovery call (need, decision-maker and timing). Hand it to the account executive.");
  // ponytail: keyword check; read the order or subscription id from Finance's connector once it exists.
  if (to === "closed_won" && !/sign|order|contract|subscription|sub_|invoice|paid|payment/i.test(text))
    return no("Closed won needs a signed order or a paid subscription id in the evidence.");
  return { ok: true };
}

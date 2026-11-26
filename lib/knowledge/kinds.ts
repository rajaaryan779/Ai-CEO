export const DOCUMENT_KINDS = ["sop", "playbook", "faq", "policy", "pricing", "brand", "messaging", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const KIND_LABEL: Record<DocumentKind, string> = {
  sop: "How-to (SOP)",
  playbook: "Playbook",
  faq: "FAQ",
  policy: "Policy",
  pricing: "Pricing",
  brand: "Brand",
  messaging: "Messaging house",
  other: "Other",
};

// Starting point when someone picks "Messaging house" (docs/departments/marketing.md §4).
export const MESSAGING_TEMPLATE = `Core message (one sentence):

Who it is for (segments):
-

Pillars (3, each with 2-4 proof points; every number needs a source and a date):
1.
   - Proof:
2.
   - Proof:
3.
   - Proof:

Words we use:
-

Never say:
-
`;

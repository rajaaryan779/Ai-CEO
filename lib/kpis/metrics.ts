// OyeLabs' lead-generation and sales funnel. Revenue booked is the outcome;
// the other four are the steps that lead to it.
export const KPIS = [
  { metric: "revenue_booked_usd", label: "Revenue booked (30 days)", format: (v: number) => `$${v.toLocaleString()}` },
  { metric: "leads_per_week", label: "Leads / week", format: (v: number) => v.toFixed(0) },
  { metric: "qualified_leads_per_week", label: "Qualified leads / week", format: (v: number) => v.toFixed(0) },
  { metric: "discovery_calls_per_week", label: "Discovery calls / week", format: (v: number) => v.toFixed(0) },
  { metric: "win_rate", label: "Win rate", format: (v: number) => `${v.toFixed(1)}%` },
] as const;

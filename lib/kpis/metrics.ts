// OyeLabs' lead-generation and sales funnel. Revenue booked is the outcome;
// the others are the steps that lead to it. Most leads come from search, so
// organic clicks and organic leads sit at the top of the funnel.
export const KPIS = [
  { metric: "revenue_booked_usd", label: "Revenue booked (30 days)", format: (v: number) => `$${v.toLocaleString()}` },
  { metric: "organic_clicks_per_week", label: "Organic clicks / week", format: (v: number) => v.toLocaleString() },
  { metric: "organic_leads_per_week", label: "Organic leads / week", format: (v: number) => v.toFixed(0) },
  { metric: "leads_per_week", label: "Leads / week", format: (v: number) => v.toFixed(0) },
  { metric: "qualified_leads_per_week", label: "Qualified leads / week", format: (v: number) => v.toFixed(0) },
  { metric: "discovery_calls_per_week", label: "Discovery calls / week", format: (v: number) => v.toFixed(0) },
  { metric: "win_rate", label: "Win rate", format: (v: number) => `${v.toFixed(1)}%` },
] as const;

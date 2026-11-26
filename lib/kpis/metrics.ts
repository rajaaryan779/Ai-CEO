export const KPIS = [
  { metric: "mrr", label: "MRR", format: (v: number) => `$${v.toLocaleString()}` },
  { metric: "signups_per_day", label: "Signups / day", format: (v: number) => v.toFixed(1) },
  { metric: "churn_rate", label: "Churn rate", format: (v: number) => `${v.toFixed(2)}%` },
  { metric: "open_support_tickets", label: "Open tickets", format: (v: number) => v.toFixed(0) },
  { metric: "nps", label: "NPS", format: (v: number) => v.toFixed(0) },
] as const;

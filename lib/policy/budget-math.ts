export type BudgetWindowKind = "daily" | "calendar_month_utc" | "lifetime";
export type BudgetScopeType = "company" | "department" | "agent";

export type BudgetPolicyRecord = {
  id?: string;
  scope_type: BudgetScopeType;
  scope_id: string;
  window_kind: BudgetWindowKind;
  amount_cents: number;
  warn_percent: number;
  hard_stop_enabled: boolean;
  is_active: boolean;
};

export type BudgetEvaluation = {
  status: "ok" | "warning" | "hard_stop";
  blocked: boolean;
  pct: number;
  reason: string | null;
};

export function windowBounds(windowKind: BudgetWindowKind, now = new Date()): { start: Date; end: Date } {
  if (windowKind === "lifetime") {
    return {
      start: new Date(Date.UTC(1970, 0, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(9999, 0, 1, 0, 0, 0, 0)),
    };
  }
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (windowKind === "calendar_month_utc") {
    return {
      start: new Date(Date.UTC(y, m, 1, 0, 0, 0, 0)),
      end: new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0)),
    };
  }
  const d = now.getUTCDate();
  return {
    start: new Date(Date.UTC(y, m, d, 0, 0, 0, 0)),
    end: new Date(Date.UTC(y, m, d + 1, 0, 0, 0, 0)),
  };
}

export function evaluateBudgetPolicy(policy: BudgetPolicyRecord, observedCents: number): BudgetEvaluation {
  if (!policy.is_active || policy.amount_cents <= 0) {
    return { status: "ok", blocked: false, pct: 0, reason: null };
  }
  const pct = Math.round((observedCents / policy.amount_cents) * 100);
  const limitUsd = (policy.amount_cents / 100).toFixed(2);
  const label = `${policy.scope_type}:${policy.scope_id} (${policy.window_kind})`;

  if (observedCents >= policy.amount_cents) {
    return {
      status: "hard_stop",
      blocked: policy.hard_stop_enabled,
      pct,
      reason: `${label} credit cap ($${limitUsd}) reached`,
    };
  }
  if (observedCents >= Math.ceil((policy.amount_cents * policy.warn_percent) / 100)) {
    return {
      status: "warning",
      blocked: false,
      pct,
      reason: `${label} reached ${pct}% of $${limitUsd} cap`,
    };
  }
  return { status: "ok", blocked: false, pct, reason: null };
}

export function evaluateHierarchySpend(
  policies: BudgetPolicyRecord[],
  spendByKey: Record<string, number>,
): { blocked: boolean; reason: string | null; warnings: string[] } {
  const warnings: string[] = [];
  for (const p of policies) {
    const key = `${p.scope_type}:${p.scope_id}:${p.window_kind}`;
    const observed = spendByKey[key] ?? 0;
    const res = evaluateBudgetPolicy(p, observed);
    if (res.blocked && res.reason) {
      return { blocked: true, reason: res.reason, warnings };
    }
    if (res.status === "warning" && res.reason) {
      warnings.push(res.reason);
    }
  }
  return { blocked: false, reason: null, warnings };
}

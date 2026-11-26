// Pure: AI usage per agent from llm_call events (tokens and dollars).
// Calls logged before token tracking only have a cost; they count as calls
// and dollars but not tokens, and `untracked` says how many there were.

export type UsageEvent = {
  agent: string | null;
  created_at: string;
  payload: {
    cost_usd?: number;
    model?: string | null;
    input_tokens?: number;
    output_tokens?: number;
    cache_write_tokens?: number;
    cache_read_tokens?: number;
    total_tokens?: number;
  };
};

export type UsageRow = {
  agent: string;
  calls: number;
  untracked: number;
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  total: number;
  cost: number;
  models: string[];
};

const empty = (agent: string): UsageRow => ({
  agent,
  calls: 0,
  untracked: 0,
  input: 0,
  output: 0,
  cacheWrite: 0,
  cacheRead: 0,
  total: 0,
  cost: 0,
  models: [],
});

function add(row: UsageRow, p: UsageEvent["payload"]) {
  row.calls += 1;
  row.cost += Number(p.cost_usd ?? 0) || 0;
  if (typeof p.total_tokens !== "number") {
    row.untracked += 1;
    return;
  }
  row.input += p.input_tokens ?? 0;
  row.output += p.output_tokens ?? 0;
  row.cacheWrite += p.cache_write_tokens ?? 0;
  row.cacheRead += p.cache_read_tokens ?? 0;
  row.total += p.total_tokens;
  if (p.model && !row.models.includes(p.model)) row.models.push(p.model);
}

// Rows sorted by cost (highest first), plus a totals row. `since` limits the period.
export function usageByAgent(events: UsageEvent[], since?: Date) {
  const rows = new Map<string, UsageRow>();
  const totals = empty("total");
  for (const e of events) {
    if (since && Date.parse(e.created_at) < since.getTime()) continue;
    const agent = e.agent ?? "system";
    if (!rows.has(agent)) rows.set(agent, empty(agent));
    add(rows.get(agent)!, e.payload);
    add(totals, e.payload);
  }
  const round = (r: UsageRow) => ({ ...r, cost: Math.round(r.cost * 10000) / 10000 });
  return { rows: [...rows.values()].map(round).sort((a, b) => b.cost - a.cost), totals: round(totals) };
}

// 66548 -> "66.5k", 1234567 -> "1.23M".
export function formatTokens(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

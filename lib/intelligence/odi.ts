export type MarketGapInput = {
  job_statement: string;
  segment: string;
  importance: number;
  satisfaction: number;
  search_keyword?: string | null;
};

export type RankedMarketGap = MarketGapInput & {
  opportunity_score: number;
};

const clamp10 = (n: number) => Math.max(1, Math.min(10, Number(n) || 1));

/**
 * Ulwick Outcome-Driven Innovation (ODI) Opportunity Score:
 * importance + max(importance - satisfaction, 0), on a 1-10 scale (max 19).
 */
export function odiScore(importance: number, satisfaction: number): number {
  const imp = clamp10(importance);
  const sat = clamp10(satisfaction);
  return Math.round((imp + Math.max(imp - sat, 0)) * 100) / 100;
}

export function rankMarketGaps(gaps: MarketGapInput[]): RankedMarketGap[] {
  return gaps
    .map((g) => ({
      ...g,
      importance: clamp10(g.importance),
      satisfaction: clamp10(g.satisfaction),
      opportunity_score: odiScore(g.importance, g.satisfaction),
    }))
    .sort((a, b) => b.opportunity_score - a.opportunity_score);
}

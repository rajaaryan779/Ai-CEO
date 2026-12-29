// What happens after a tool finishes. No imports, so plain Node checks can run it.
// A report-only tool (registry `reportOnly`) reads results and changes nothing, so no KPI effect is
// simulated for it. Its sample results are made up, so they never reach the CEO or another bot.
export function afterRunEffects(reportOnly: boolean, data: Record<string, unknown>) {
  return { simulateKpi: !reportOnly, shareResult: !(reportOnly && data.sample === true) };
}

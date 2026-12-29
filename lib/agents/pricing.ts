// Estimated cost of an API call, so the daily spend cap also stops agents that
// call a provider directly (the CLI reports its own cost). US dollars per million
// tokens; an unknown model is priced like a mid-range one rather than as free.
type Usage = { input_tokens: number; output_tokens: number; cache_write_tokens: number; cache_read_tokens: number };

const RATES: Array<[RegExp, number, number]> = [
  [/opus/i, 15, 75],
  [/haiku|mini|flash|deepseek|llama/i, 1, 5],
  [/./, 3, 15],
];

export function estimateCostUsd(model: string, usage: Usage): number {
  const [, input, output] = RATES.find(([re]) => re.test(model))!;
  const n = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  const cost =
    n(usage.input_tokens) * input +
    n(usage.output_tokens) * output +
    n(usage.cache_write_tokens) * input * 1.25 +
    n(usage.cache_read_tokens) * input * 0.1;
  return Math.round(cost) / 1_000_000;
}

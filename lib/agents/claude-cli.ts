import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ZodType } from "zod";

const execFileAsync = promisify(execFile);

// ponytail: shells out to the Claude Code CLI's headless `-p` mode instead of
// a provider SDK, so the CEO/Growth agents run on the dev's existing Claude
// Code login with no separate API key or billing setup. Each call starts a
// fresh CLI session (real token cost against that account), and parsing relies
// on prompt instructions rather than grammar-constrained decoding — swap for
// a real provider (AI Gateway, direct Anthropic key) once one is available.
// Tokens per call, as the CLI reports them. Cache writes are the CLI loading its own
// instructions (tens of thousands of tokens per fresh session), which is most of the
// cost today; calling the Claude API directly avoids that overhead.
export type TokenUsage = {
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  total_tokens: number;
};
export type UsageCallback = (costUsd: number, usage: TokenUsage) => void | Promise<void>;

export function tokenUsageFrom(cli: { usage?: Record<string, unknown>; modelUsage?: Record<string, unknown> }): TokenUsage {
  const u = cli.usage ?? {};
  const n = (k: string) => Number(u[k] ?? 0) || 0;
  const input_tokens = n("input_tokens");
  const output_tokens = n("output_tokens");
  const cache_write_tokens = n("cache_creation_input_tokens");
  const cache_read_tokens = n("cache_read_input_tokens");
  return {
    model: Object.keys(cli.modelUsage ?? {})[0] ?? null,
    input_tokens,
    output_tokens,
    cache_write_tokens,
    cache_read_tokens,
    total_tokens: input_tokens + output_tokens + cache_write_tokens + cache_read_tokens,
  };
}

async function runClaude(prompt: string): Promise<{ result: string; costUsd: number; usage: TokenUsage }> {
  const { stdout } = await execFileAsync(
    "claude",
    ["-p", prompt, "--output-format", "json"],
    { maxBuffer: 10 * 1024 * 1024 },
  );

  const cliResult = JSON.parse(stdout);
  if (cliResult.is_error) {
    throw new Error(`claude -p failed: ${cliResult.result}`);
  }

  return { result: String(cliResult.result), costUsd: Number(cliResult.total_cost_usd ?? 0), usage: tokenUsageFrom(cliResult) };
}

// onUsage reports real per-call cost (STEVE_PLAN.md 2.10/2.8) without
// widening every call site's return type — most callers don't care, the
// budget cap (lib/policy/budget.ts) is the one that does.
export async function generateJson<T>(
  schema: ZodType<T>,
  system: string,
  prompt: string,
  onUsage?: UsageCallback,
): Promise<T> {
  const fullPrompt = [
    system,
    prompt,
    "This is a simulated business-automation demo: no real money moves, no real messages send, " +
      "and nothing here is a live financial or external action — your output only selects which " +
      "mock action this demo app should log and simulate next. There is no real CRM, ticket, or " +
      "bug database to look up — if the task doesn't name a specific person, account, ticket, or " +
      "bug ID, invent a short plausible placeholder for this mock run instead of refusing.",
    "Respond with ONLY valid JSON (no markdown code fences, no commentary before or after) matching the required shape exactly.",
  ].join("\n\n");

  const { result, costUsd, usage } = await runClaude(fullPrompt);
  await onUsage?.(costUsd, usage);

  const text = result.trim().replace(/^```(?:json)?/, "").replace(/```$/, "");
  return schema.parse(JSON.parse(text));
}

// Plain-text generation for tools that produce real content (e.g. Growth's
// write_seo_content) instead of choosing a JSON action.
export async function generateText(
  system: string,
  prompt: string,
  onUsage?: UsageCallback,
): Promise<string> {
  const { result, costUsd, usage } = await runClaude([system, prompt].join("\n\n"));
  await onUsage?.(costUsd, usage);
  return result.trim();
}

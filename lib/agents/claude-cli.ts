import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ZodType } from "zod";
import { isServerless } from "../jobs/secret.ts";
import { estimateCostUsd } from "./pricing.ts";

const execFileAsync = promisify(execFile);

let cachedBinary: string | null = null;

// The Claude Code executable. On Windows `claude` is an npm `.cmd` shim, which
// execFile cannot run without a shell (spawn ENOENT), so resolve the real
// claude.exe: CLAUDE_BIN, then claude.exe on PATH, then the shim's target.
export function claudeBinary(): string {
  if (cachedBinary) return cachedBinary;
  const fromEnv = process.env.CLAUDE_BIN?.trim();
  if (fromEnv) return (cachedBinary = fromEnv);
  if (process.platform !== "win32") return (cachedBinary = "claude");
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const exe = path.join(dir, "claude.exe");
    if (existsSync(exe)) return (cachedBinary = exe);
  }
  for (const dir of dirs) {
    const shim = path.join(dir, "claude.cmd");
    if (!existsSync(shim)) continue;
    const target = readFileSync(shim, "utf8").match(/"%dp0%\\([^"]+\.exe)"/i)?.[1];
    if (target && existsSync(path.join(dir, target))) return (cachedBinary = path.join(dir, target));
  }
  return (cachedBinary = "claude");
}

async function runAnthropicApi(prompt: string, apiKey: string): Promise<{ result: string; costUsd: number; usage: TokenUsage }> {
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 8000, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(120_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    content?: Array<{ text?: string }>;
    usage?: Record<string, unknown>;
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(json.error?.message ?? `Anthropic HTTP ${res.status}`);
  const usage = { ...tokenUsageFrom({ usage: json.usage }), model };
  return { result: (json.content ?? []).map((c) => c.text ?? "").join(""), costUsd: estimateCostUsd(model, usage), usage };
}

// ponytail: shells out to the Claude Code CLI's headless `-p` mode instead of
// a provider SDK, so the CEO/Growth agents run on the dev's existing Claude
// Code login with no separate API key or billing setup. Each call starts a
// fresh CLI session (real token cost against that account), and parsing relies
// on prompt instructions rather than grammar-constrained decoding — swap for
// a real provider (AI Gateway, direct Anthropic key) once one is available.
// Tokens per call, as the CLI reports them.
export type TokenUsage = {
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  total_tokens: number;
};
// A signed-out CLI stops every agent without its own key, so say how to fix it.
const cliError = (reason: string) =>
  new Error(
    `claude -p failed: ${reason}` +
      (/authenticat|oauth|\/login|not logged in/i.test(reason)
        ? ". Sign in again by running `claude` in a terminal, or save an API key for this agent on its page."
        : ""),
  );

export type UsageCallback = (costUsd: number, usage: TokenUsage) => void | Promise<void>;

export function tokenUsageFrom(cli: { usage?: Record<string, unknown>; modelUsage?: Record<string, unknown> }): TokenUsage {
  const u = cli.usage ?? {};
  const n = (k: string) => Number(u[k] ?? 0) || 0;
  const input_tokens = n("input_tokens");
  const output_tokens = n("output_tokens");
  const cache_write_tokens = n("cache_creation_input_tokens");
  const cache_read_tokens = n("cache_read_input_tokens");
  return {
    // The CLI may also list a small helper model; the one that did the work cost the most.
    model:
      Object.entries((cli.modelUsage ?? {}) as Record<string, { costUSD?: number }>).sort((a, b) => (b[1]?.costUSD ?? 0) - (a[1]?.costUSD ?? 0))[0]?.[0] ?? null,
    input_tokens,
    output_tokens,
    cache_write_tokens,
    cache_read_tokens,
    total_tokens: input_tokens + output_tokens + cache_write_tokens + cache_read_tokens,
  };
}

// A hung CLI (expired login prompt, network stall) would otherwise wedge a task in "running".
const CLI_TIMEOUT_MS = Number(process.env.CLAUDE_CLI_TIMEOUT_MS) || 300_000;

// The model size picked in the agent's settings; the CLI resolves it to its newest version.
export type ModelTier = "haiku" | "sonnet" | "opus";

// Without these the CLI loads this person's own plugins, connectors, tools and notes into every
// agent call: about 50,000 extra tokens and most of a minute. An agent only needs to answer.
const LEAN_ARGS = [
  "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence",
  "--system-prompt", "You write for a business app. Follow the instructions in the message exactly.",
];

async function runClaude(prompt: string, tier: ModelTier = "sonnet"): Promise<{ result: string; costUsd: number; usage: TokenUsage }> {
  // A hosted server has no logged-in Claude Code: use the API key set on the server.
  // In development the local Claude Code is used, as before, even if a key is set.
  if (process.env.ANTHROPIC_API_KEY && process.env.NODE_ENV !== "development") return runAnthropicApi(prompt, process.env.ANTHROPIC_API_KEY);
  if (isServerless()) {
    throw new Error("Live AI is off on the hosted app: set ANTHROPIC_API_KEY on the server, or save an API key on the agent");
  }
  let stdout: string;
  try {
    const run = execFileAsync(claudeBinary(), ["-p", "--output-format", "json", "--model", tier, ...LEAN_ARGS], {
      cwd: tmpdir(), // outside the project, so its CLAUDE.md is not read either
      maxBuffer: 10 * 1024 * 1024,
      timeout: CLI_TIMEOUT_MS,
      killSignal: "SIGKILL",
    });
    // Sent on stdin: Windows refuses a command line over 32,000 characters. If the CLI
    // exits early the write fails too, and the exit is the error worth reporting.
    run.child.stdin?.on("error", () => {});
    run.child.stdin?.end(prompt);
    ({ stdout } = await run);
  } catch (err) {
    const e = err as { killed?: boolean; code?: unknown };
    if (e.killed && e.code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      throw new Error(`claude -p timed out after ${Math.round(CLI_TIMEOUT_MS / 1000)}s and was killed`);
    }
    // A non-zero exit's message repeats the whole prompt; report the CLI's own error instead.
    const out = (err as { stdout?: string }).stdout ?? "";
    let reason = "";
    try {
      reason = String(JSON.parse(out).result ?? "");
    } catch {
      reason = out.trim().slice(0, 300);
    }
    throw cliError(reason || `exit code ${(err as { code?: unknown }).code ?? "unknown"}`);
  }

  const cliResult = JSON.parse(stdout);
  if (cliResult.is_error) {
    throw cliError(String(cliResult.result));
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
  tier?: ModelTier,
): Promise<T> {
  const fullPrompt = [
    system,
    prompt,
    "You can't act yourself: your output only tells the app what to do next, and the app checks it against the " +
      "founder's rules and approvals first. Never invent a person, account, number or id. If a detail is missing, " +
      "leave that field out or say what is missing.",
    "Respond with ONLY valid JSON (no markdown code fences, no commentary before or after) matching the required shape exactly.",
  ].join("\n\n");

  const { result, costUsd, usage } = await runClaude(fullPrompt, tier);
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
  tier?: ModelTier,
): Promise<string> {
  const { result, costUsd, usage } = await runClaude([system, prompt].join("\n\n"), tier);
  await onUsage?.(costUsd, usage);
  return result.trim();
}

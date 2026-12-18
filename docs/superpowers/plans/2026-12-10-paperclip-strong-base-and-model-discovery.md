# Paperclip Strong-Base & Dynamic Model Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` or `superpowers:subagent-driven-development` to implement this plan **task-by-task**. For each task, run the `reverse-engineer-anything` (`rea`) inspection on the cited Paperclip files *immediately before* implementing that task — do not bulk-port everything at once.

**Goal:** Give Ai-CEO a production-grade foundation modeled on Paperclip's verified architecture: automatic model discovery from API keys and custom endpoints, real multi-provider LLM execution, strict per-bot budget & tool enforcement, atomic task claiming, and a bounded, reliable feedback loop.

**Architecture:** We keep Ai-CEO's Next.js 16 + Supabase + Vercel Workflow stack intact while replacing hardcoded stubs (`claude -p` CLI only, hardcoded `haiku/sonnet/opus` tiers, unenforced per-bot budgets, silent workflow catches, and unguarded replanning) with Paperclip-proven patterns adapted cleanly to Supabase Postgres and TypeScript.

**Tech Stack:** Next.js 16.4 (App Router), TypeScript, Zod, Supabase Postgres (`getServiceSupabase` for `bot_secrets`), Vercel `workflow`, Node `*.check.mjs` verification scripts.

## Global Constraints
- **One task at a time**: Reverse-engineer Paperclip's relevant module for the *current* task only, implement cleanly in Ai-CEO, verify with `npx tsc --noEmit` + unit checks, and commit before starting the next task.
- **Zero secret leakage**: `bot_secrets.api_key_secret` and custom endpoint credentials stay server-side (`getServiceSupabase()` only); UI and API responses return only `api_key_masked`.
- **No fabricated numbers**: All spend, token counts, and outcome scores are computed deterministically in TypeScript/SQL.
- **SSRF & validation**: Custom `endpoint_url` inputs must validate `http:`/`https:` schemes and block private/metadata IPs in production unless explicitly local dev.

## Review Focus (Failure Modes to Pin with Tests)
1. **Invalid or unreachable custom endpoint URL / bad API key**: Model discovery returns `{ ok: false, models: fallbackModels, source: "fallback", error }` cleanly without throwing 500 or wiping the user's saved config.
2. **Duplicate task trigger / race condition**: Two concurrent calls to `runDeptTask(taskId)` must result in only one atomic `queued -> running` claim; the second call exits cleanly.
3. **Per-bot budget exhaustion**: A bot with `credit_cap_usd = $1` must be blocked by `spendBlockedReason(businessId, "marketing", botId)` once its `llm_call` events (`payload.bot_id === botId`) reach `$1.00`, and `resolveApproval` must also re-check budget before executing.
4. **Runaway replanning loop**: `checkAndReplan` must stop after `MAX_REPLANS_PER_OBJECTIVE` (2) so failing tasks cannot drain the daily budget in an infinite loop.
5. **Cross-tenant lesson leakage**: `lessonsTextFor` and `planForObjective` must filter `lessons` by `business_id`.

---

## Paperclip vs. Ai-CEO Gap Summary

| Capability | Paperclip (`ultron`) | Ai-CEO Current State | Target Task |
|---|---|---|---|
| Model discovery & custom endpoints | `ServerAdapterModule.listModels/refreshModels`, `fetchAnthropicModels`, `fetchOpenAiModels`, `httpAdapter`, `test-environment` | Hardcoded `haiku/sonnet/opus`; no `endpoint_url`; no `/models` fetch | **Task 1** |
| Multi-provider execution | Adapter registry (`execute(ctx)`) + `secretsSvc.resolveAdapterConfigForRuntime` | Hardcoded `execFile("claude", ["-p", ...])`; ignores `bot_secrets` & `adapter_type` | **Task 2** |
| Per-bot budgets & cost events | `costEvents` + `budgets.evaluateCostEvent` + `pauseScopeForBudget` | `runDeptTask` omits `botId`; `llm_call` omits `bot_id`; `resolveApproval` skips check | **Task 3** |
| Atomic claim & tool/policy guards | `claimQueuedRun` + `withAgentStartLock` + `maxConcurrentRuns` | Non-atomic `queued -> running`; `allowed_tools`/`timeout_sec` unused; `lessons` unfiltered | **Task 4** |
| Feedback loop & handoffs | `run-liveness-continuations.ts`, `scheduleBoundedRetryForRun`, `enqueueWakeup` | `feedback_loop_enabled`/`auto_route` dead flags; silent `try/catch`; no replan cap | **Task 5** |
| Stuck run & approval recovery | `reapOrphanedRuns` + `startHeartbeatSchedulerInterval` | `expireOverdueApprovals` has no trigger; no stale `running` reaper | **Task 6** |

---

### Task 1: Dynamic Model Discovery & Custom Endpoint Fetching (API + UI)

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\packages\adapters\claude-local\src\server\models.ts`
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\adapters\codex-models.ts`
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\routes\agents.ts` (`/adapters/:type/models`, `/adapters/:type/test-environment`)

**Files:**
- Create: `supabase/migrations/20261210010000_bot_model_and_endpoint.sql`
- Create: `lib/marketing/model-discovery.ts`
- Create: `lib/marketing/model-discovery.check.mjs`
- Create: `app/api/marketing/models/discover/route.ts`
- Modify: `lib/marketing/bots.ts`
- Modify: `lib/marketing/schemas.ts`
- Modify: `lib/marketing/workspace.ts`
- Modify: `app/api/marketing/bots/[botId]/route.ts`
- Modify: `app/api/marketing/bots/[botId]/secret/route.ts`
- Modify: `components/marketing/agent-detail-page.tsx`
- Modify: `components/marketing/bot-settings-drawer.tsx`
- Modify: `components/marketing/connectors-tab.tsx`

**Interfaces:**
- `discoverModels(input: { provider: SecretProvider; apiKey?: string; endpointUrl?: string; customHeaders?: Record<string, string>; forceRefresh?: boolean }): Promise<{ ok: boolean; models: DiscoveredModel[]; source: "live" | "fallback"; error?: string }>`
- `POST /api/marketing/models/discover` -> accepts `{ provider, api_key?, endpoint_url?, custom_headers?, botId?, forceRefresh? }`, resolves stored `bot_secrets` if `botId` is provided and `api_key` is omitted, returns discovered models.

- [ ] **Step 1:** Reverse-engineer Paperclip's `claude-local/src/server/models.ts` and `codex-models.ts` (60s TTL cache, provider `/v1/models` fetch, static fallback merge).
- [ ] **Step 2:** Write `lib/marketing/model-discovery.check.mjs` testing URL normalization, provider header construction (`anthropic`, `openai`, `openrouter`, `gemini`, `custom`), fallback behavior on network error, and invalid URL rejection.
- [ ] **Step 3:** Add migration `20261210010000_bot_model_and_endpoint.sql` adding `model_id text`, `endpoint_url text`, `custom_headers jsonb` to `marketing_bot_configs` and `endpoint_url text` to `bot_secrets`.
- [ ] **Step 4:** Implement `lib/marketing/model-discovery.ts` and `app/api/marketing/models/discover/route.ts`.
- [ ] **Step 5:** Update `schemas.ts`, `workspace.ts`, `bots/[botId]/route.ts`, and `bots/[botId]/secret/route.ts` to persist `model_id` and `endpoint_url`.
- [ ] **Step 6:** Update `AgentDetailPage`, `BotSettingsDrawer`, and `ConnectorsTab`:
  - Typing/saving an API key automatically triggers model discovery and populates the Model selector.
  - Selecting **Custom Endpoint** reveals `Endpoint URL` + `API Key` + optional headers and auto-fetches models from `${endpointUrl}/v1/models` (or `/models`).
- [ ] **Step 7:** Run `node lib/marketing/model-discovery.check.mjs` and `npx tsc --noEmit`, then commit.

---

### Task 2: Real Multi-Provider Runtime Adapter Layer

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\packages\adapter-utils\src\types.ts`
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\adapters\http\execute.ts`

**Files:**
- Create: `lib/agents/llm-adapter.ts`
- Create: `lib/agents/llm-adapter.check.mjs`
- Modify: `lib/agents/claude-cli.ts`
- Modify: `lib/agents/department.ts`

**Interfaces:**
- `AgentExecutionOverrides`: `{ botId?: string; adapterType?: AdapterType; modelId?: string; endpointUrl?: string; apiKey?: string; systemPromptOverride?: string; timeoutSec?: number; envVars?: Record<string, string> }`
- `generateJson(schema, prompt, opts?, overrides?)` and `generateText(prompt, opts?, overrides?)` route to `anthropic_api`, `openai_api`, `openrouter`, `gemini_api`, `custom_http`, or `claude_local`.

- [ ] **Step 1:** Reverse-engineer Paperclip's `AdapterExecutionContext` / `AdapterExecutionResult` and `http/execute.ts`.
- [ ] **Step 2:** Write `lib/agents/llm-adapter.check.mjs` verifying request payload formatting and usage normalization across providers.
- [ ] **Step 3:** Implement `lib/agents/llm-adapter.ts` and wire `lib/agents/claude-cli.ts` + `lib/agents/department.ts` to load `marketing_bot_configs` + `bot_secrets` and pass `overrides` + accurate token/cost metadata into `llm_call` events.
- [ ] **Step 4:** Run `node lib/agents/llm-adapter.check.mjs` and `npx tsc --noEmit`, then commit.

---

### Task 3: Per-Bot Budget Enforcement & Accurate Spend Attribution

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\budgets.ts`
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\costs.ts`

**Files:**
- Modify: `lib/agents/department.ts`
- Modify: `lib/policy/budget.ts`
- Create: `lib/policy/budget.check.mjs`

- [ ] **Step 1:** Reverse-engineer Paperclip's `budgets.ts` (`evaluateCostEvent`, `pauseScopeForBudget`).
- [ ] **Step 2:** Write `lib/policy/budget.check.mjs` testing `spendBlockedReason` with `marketing:<botId>` scope and `llm_call` events containing `payload.bot_id`.
- [ ] **Step 3:** Fix `runDeptTask` to resolve `botId` before budget check, pass `botId` to `spendBlockedReason`, include `bot_id` in `llm_call` payloads, and re-check `business.status === "paused"` + `spendBlockedReason` in `resolveApproval`.
- [ ] **Step 4:** Run `node lib/policy/budget.check.mjs` and `npx tsc --noEmit`, then commit.

---

### Task 4: Atomic Task Claiming, Concurrency Guard & Runtime Policy Enforcement

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\heartbeat.ts` (`claimQueuedRun`, `startNextQueuedRunForAgent`)
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\agent-start-lock.ts`

**Files:**
- Modify: `lib/agents/department.ts`
- Modify: `lib/agents/ceo.ts`
- Create: `lib/agents/claim.check.mjs`

- [ ] **Step 1:** Reverse-engineer Paperclip's `claimQueuedRun` and `maxConcurrentRuns` guard.
- [ ] **Step 2:** Write `lib/agents/claim.check.mjs` verifying tool allow/approval/block precedence and `business_id` lesson filtering.
- [ ] **Step 3:** Replace the non-atomic `queued -> running` transition in `runDeptTask` with `.eq("status", "queued").select().maybeSingle()`, enforce `max_concurrent_runs` / `cooldown_sec` / `timeout_sec` and `allowed_tools` / `approval_tools` / `blocked_tools`, and add `.eq("business_id", businessId)` to `lessonsTextFor` and `planForObjective`.
- [ ] **Step 4:** Run `node lib/agents/claim.check.mjs` and `npx tsc --noEmit`, then commit.

---

### Task 5: Strong Feedback Loop, Bounded Replan Guard & Real Handoff Execution

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\recovery\run-liveness-continuations.ts`
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\heartbeat.ts` (`scheduleBoundedRetryForRun`)

**Files:**
- Modify: `workflows/task-run.ts`
- Modify: `lib/agents/department.ts`
- Modify: `lib/agents/evaluator.ts`
- Create: `lib/agents/feedback-loop.check.mjs`

- [ ] **Step 1:** Reverse-engineer Paperclip's `run-liveness-continuations.ts` (bounded continuation attempts + idempotency keys).
- [ ] **Step 2:** Write `lib/agents/feedback-loop.check.mjs` testing `feedback_loop_enabled` gating, `MAX_REPLANS_PER_OBJECTIVE` cap, and handoff cycle prevention.
- [ ] **Step 3:** Wire `marketing_department_settings.feedback_loop_enabled` & `auto_route`, remove silent `catch` swallowing in `workflows/task-run.ts`, enforce `MAX_REPLANS_PER_OBJECTIVE = 2`, evaluate failed/denied tasks, and enqueue real follow-up handoff tasks when `auto_route` is enabled.
- [ ] **Step 4:** Run `node lib/agents/feedback-loop.check.mjs` and `npx tsc --noEmit`, then commit.

---

### Task 6: Scheduled Approval Sweep & Orphaned Run Recovery

**Paperclip Reference (RE before implementing):**
- `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\server\src\services\heartbeat.ts` (`reapOrphanedRuns`)

**Files:**
- Create: `lib/agents/recovery.ts`
- Create: `app/api/cron/heartbeat/route.ts`

- [ ] **Step 1:** Reverse-engineer Paperclip's `reapOrphanedRuns` stale-threshold logic.
- [ ] **Step 2:** Implement `reapStaleRunningTasks(staleMs = 5 * 60 * 1000)` + `expireOverdueApprovals` sweep in `lib/agents/recovery.ts` and expose `POST /api/cron/heartbeat` (protected by `CRON_SECRET` when set).
- [ ] **Step 3:** Run `npx tsc --noEmit` and `npm run lint`, then commit.

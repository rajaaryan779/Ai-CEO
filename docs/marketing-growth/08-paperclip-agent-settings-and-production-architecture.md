# 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings

**Status:** Architectural Specification (Reverse-Engineered from Paperclip `ultron`)  
**Target Codebase:** `f:\Ai-CEO`  
**Reference Codebase:** `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron`  
**Last Updated:** 2026-12-11 (§0 added; the Paperclip sections are unchanged)  

---

## 0. What Ai-CEO Has Built (2026-12-11)

Part of §6 now exists, in a simpler shape than proposed:

| Proposed in §6 | Built | Where |
|---|---|---|
| `agent_bots` table | `marketing_bot_configs` keyed by `(business_id, bot_id)` with text ids. Bot definitions (`intel`, `seo`, `creative`, `scheduler`, `publisher`, `analytics`, their `defaultTools` and handoff targets) stay in code. Rows also hold settings for non-bot agents (CEO, Marketing Head, Sales) | `lib/marketing/bots.ts`, migrations `20261207010000`, `20261210000000`, `20261210010000` |
| Model profile / adapter | Per agent: `adapter_type` (`claude_local` default, or `anthropic_api`, `openai_api`, `openrouter`, `gemini_api`, `nvidia_api`, `deepseek_api`, `custom_http`), `model_tier` (haiku/sonnet/opus), `model_id`, `endpoint_url`, `custom_headers`, `timeout_sec` (used as the call timeout). A saved API key switches `claude_local` to that provider's API. No cheap/default profile pair | `resolveAgentModelConfig` in `lib/agents/llm-adapter.ts` |
| Scoped secrets | `bot_secrets` (service role only; masked in the UI). If the service role key is missing, keys fall back to `.local-data/agent-store.json` (local dev only) | `lib/agents/local-store.ts`, `/api/marketing/bots/[botId]/secret`, `/api/agents/[agentKey]/secret` |
| Permissions | Per-bot `allowed_tools`, `approval_tools`, `blocked_tools`, `enabled` (paused bot = its tasks stay queued), enforced in `runDeptTask` (`botScopeFor`, `scopeDeptToBot`) | `lib/agents/department.ts` |
| `budget_policies` / `budget_incidents` | Built with scopes `company`, `department`, `agent` (a bot is `agent` scope `marketing:<bot>`), windows `daily`, `calendar_month_utc`, `lifetime`, 80% warning and hard stop; checked before tasks and chats. No `campaign` scope | `lib/policy/budget.ts`, migration `20261207020000` |
| Run policy / heartbeat | Columns saved from the bot page (`heartbeat_enabled`, `heartbeat_interval_sec`, `max_concurrent_runs`, `wake_on_demand`, `cooldown_sec`, `continue_after_max_turn`, `continuation_attempts`, `continuation_delay_sec`, `grace_sec`, `env_vars`) but **not enforced**: no heartbeat workflow, cooldown or concurrency guard | `components/marketing/agent-detail-page.tsx` |
| Chain of command | `reports_to` column; in code every bot reports to Marketing Head and Marketing Head to the CEO (`marketing_handoffs`, `events.type = department_report_to_ceo`) | `lib/agents/department.ts` |
| `tasks` additions | `bot_id`, `priority`, `delegated_by` (and `parent_task_id`, which predates this doc). No `blocked_by_task_ids`, `responsible_member_id` or `escalation_at` | migration `20261211000000` |
| Bot detail UI on `/agents` | Per-bot window `/departments/marketing/agents/[botId]` (identity, adapter/model/key, instructions, run policy, credit cap, tool permissions, live runs; tabs Workspace & Chat, Documents, Media). Other agents get chat + credentials on `/agents/[id]` | `components/marketing/agent-detail-page.tsx`, `app/agents/[id]/page.tsx` |
| Chat | `agent_messages`, `agent_chat_sessions` (session rotation and compaction). Chat cannot run tools; **Delegate Task** creates and runs a task | `app/api/agents/[agentKey]/chat/route.ts`, `lib/agents/chat.ts` |

Not built: `bot_runs` run ledger, `workflows/heartbeat.ts`, dependency wakeups, `mcp_servers.installed_bot_ids` (MCP tools are assigned per department), bot-level trust presets, config revisions.

---

## 1. Executive Overview & Industry Benchmarks

### Why Production Agent Settings Matter
When this was written, `Ai-CEO` operated with one agent per department (`marketing`, `sales`) defined in `lib/agents/registry.ts`, a daily global/per-agent USD cap in `lib/policy/budget.ts`, and sequential durable execution in `workflows/task-run.ts` (see §0 for what changed). While clean for an MVP, scaling to an enterprise-ready AI operating team—where a department (e.g., Marketing) comprises multiple specialized bots (SEO Writer, Lifecycle Marketer, Community Manager, Intelligence Analyst) collaborating asynchronously—requires **production-grade control planes**.

Empirical industry data from 2025–2026 underscores why naive "prompt-and-pray" configurations fail in production:
* **Budget Overruns Are the Norm:** Joint research from Mavvrik and Benchmarkit found that **80–85% of enterprises miss their AI infrastructure budget forecasts by more than 25%** because autonomous multi-step loops and recursive tool calls multiply token consumption unpredictably ([Mavvrik / Grep.ai](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFhJ_QEZ-PejK7jyQDqjLa8rO9bYrl9YwvkizVzmvvd1p-sXo96Mx-jIzoMjFYgb36JqfZoBXpAaD9t3XvuLsLwLcnm-LUPhS6MyvU3SFyLmwgwZZN6okd1O5KboCdyDZN6Glp16DrA3hvJ0A==)).
* **Framework & Tool-Schema Overhead Swings Costs 3x–5x:** Empirical benchmarks across multi-agent orchestrators (LangGraph, CrewAI, AutoGen 0.4, Google ADK) show that verbose tool schemas, bloated system prompts, and unpruned handoff histories swing per-task token costs by **3x to 5x** for identical work ([Agent-Harness.ai](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGQ6Z7ZlIFqZRRHSpI0LoQlBj9bgrMaqrTI9Na-RVpnwXOilNiPn08ple1I6GeaNYmIqhgZFDSZs-VfGkHRvMweFdk6yjZDhEtsqMmCv-tCT1HUW5BiVod8W455ncofHooGEhJx2WCXAHAQ_LkBEbscACOaswRgOTxIvOrj4nxGiCOHREA-ZPjXvm_m)).
* **Multi-Agent Loops Multiply Single-Agent Spend 15x+:** Without hard circuit breakers (per-agent quotas, cooldowns, max concurrent runs, and runaway loop detection), cyclic agent-to-agent handoffs can multiply baseline API costs by **15x or more** ([AugmentCode](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEhEW8bU5y0CKrzjkwwG0RNuzduBdWZsBv2qfNe1l5SB9RMPU-yb_Vo9Vw_7TeRVDY3jbM5w18EKK-gehv7Cit3g1gt525t7GdWZU8SE3DtPuwBeMBQUB08ZoY5uvDNKzgWkofXyLB7E18AyRLFeq5d5JTesx9o8O7x2E1aeLQH0z6NyraB)).
* **Governance Gaps Kill Deployments:** Enterprise AI gateways (Kong AI Gateway, TrueFoundry) and analysts (Gartner) emphasize that production deployments require **pre-execution budget enforcement**, **least-privilege RBAC / MCP tool scoping**, and **asynchronous Human-in-the-Loop (HITL) approval gates** with immutable audit trails ([Sedai](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHZs2AlV8em_qs7uE3hJfDRseQuAqsKSgH0rLECnX7AfJDzpL0D63rI3uoYaQ8biJYCnyuvLJNJY66b7r9tmRMx17m0xiuBHHMe404MYh-wwXgrbQoaCY44DDDqa2PrTn8blrHE5RG3d-NOOUgusRBx), [Databricks](https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEjdRDF9itzb94llnAmEYjsH2GXfYTgNxbPnQyLeUtEh51TIWbZSyNxiYPVLZV-qstu9-EVts0zGNVp3OuL2ktSSmVUV0HDhD0iVJK8PLvvNyUyb9hRiLMqKeYA76teCEkZNR6M1zFYL41akIk=)).

Paperclip (`ultron`) solves every one of these production challenges with a rigorous, database-backed architecture across Drizzle ORM (`packages/db/src/schema/`), Zod contracts (`packages/shared/src/`), Express/service layers (`server/src/services/`), and React control surfaces (`ui/src/pages/`, `ui/src/components/`).

---

## 2. Target Architecture & End-to-End Pipeline

Paperclip models an AI company as a **hierarchical graph of typed Agents** organized into **Projects / Teams (`TEAM.md`)** and orchestrated through **Pipelines**, **Routines**, **Wakeup Requests**, and **Heartbeat Runs**, all bounded by **Budget Policies**, **Trust Boundaries**, and **Tool Access Gateways**.

```mermaid
flowchart TD
    CEO["CEO / Human / Pipeline Stage"] -->|"Assigns Issue or Triggers Routine"| Wakeup["agent_wakeup_requests\n(coalescing + idempotencyKey)"]
    Wakeup -->|"Evaluates invokability &\nbudgetPolicies"| Gate{"Pre-Flight Gates:\n1. Agent status != paused/terminated\n2. Budget != hard_stop\n3. Cooldown & maxConcurrentRuns\n4. Trust & Assignment Policy"}
    Gate -->|"Blocked"| Incident["budget_incidents / errorReason\n+ Notify responsibleUserId"]
    Gate -->|"Allowed"| Run["heartbeat_runs\n(adapterType + modelProfile + env)"]
    Run -->|"Loads only INSTALLED\ntoolConnections & skills"| Exec["Adapter Execution\n(claude_local, codex_local, http, etc.)"]
    Exec -->|"Tool call via\nMCP Gateway"| ToolGate{"tool_access Policy:\nallow / require_approval / deny\n+ tool_rate_limits"}
    ToolGate -->|"require_approval"| Approval["approvals + issue_thread_interactions\n(HITL Pause)"]
    ToolGate -->|"allow"| Result["heartbeat_run_events +\ncost_events + issue_work_products"]
    Result -->|"Advances pipeline_stages\nor resolves issue_relations"| Next["Dependency Wakeup /\nStage Automation / Watchdog"]
    Result -->|"Outcome + Token Spend"| Feedback["agent_runtime_state +\nspentMonthlyCents + work_assessments"]
```

---

## 3. Individual Bot / Agent Settings in Paperclip

All individual bot settings are persisted across `agents` (`packages/db/src/schema/agents.ts`), `agent_config_revisions`, `agent_runtime_state`, and `tool_access.ts`, validated by `packages/shared/src/validators/agent.ts`, and edited in `ui/src/pages/AgentDetail.tsx`, `ui/src/components/AgentConfigForm.tsx`, and `ui/src/pages/AgentToolsTab.tsx`.

### 3.1 Model & Adapter Selection
Paperclip decouples **who the agent is** from **which runtime executes it**:
* **Adapter Types (`AGENT_ADAPTER_TYPES` in `packages/shared/src/constants.ts`):**
  `process`, `http`, `claude_local`, `codex_local`, `paperclip_runner`, `cursor_cloud`, `gemini_local`, `grok_local`, `hermes_gateway`, `hermes_local`, `kimi_local`, `opencode_local`, `pi_local`, `cursor`, `openclaw_gateway`.
* **Adapter-Agnostic Keys (`ADAPTER_AGNOSTIC_KEYS`):**
  `env`, `promptTemplate`, `instructionsFilePath`, `cwd`, `timeoutSec`, `graceSec`, `bootstrapPromptTemplate`, `paperclipSkillSync` — these survive adapter swaps without data loss.
* **Multi-Tier Model Profiles (`runtimeConfig.modelProfiles`):**
  Defined in `agentRuntimeConfigSchema` (`packages/shared/src/validators/agent.ts`):
  ```ts
  runtimeConfig: {
    modelProfiles: {
      cheap?: {
        enabled?: boolean,
        label?: string,
        adapterConfig: Record<string, unknown> // e.g., Haiku / Flash / Mini model override
      }
    }
  }
  ```
  Allows an agent to route routine/triage heartbeats to a low-cost model profile while reserving frontier models for complex synthesis.
* **Execution Environment Binding:** `agents.defaultEnvironmentId` binds the bot to a local host, SSH target, or managed sandbox (`environments` table), verified pre-flight via `testAdapterEnvironmentSchema`.

### 3.2 System Instructions & Persona
* **Identity Fields (`agents`):** `name`, `role` (`ceo | cto | cmo | cfo | security | engineer | designer | pm | qa | devops | researcher | general`), `title`, `icon` (`AGENT_ICON_NAMES`), `capabilities` (free-text capability summary read by planners/CEO when routing tasks).
* **Managed vs. External Instructions Bundle (`createAgentInstructionsBundleSchema` & `updateAgentInstructionsBundleSchema`):**
  * `mode`: `"managed"` (Paperclip-hosted virtual/managed folder) or `"external"` (repo-backed path).
  * `rootPath` & `entryFile` (typically `AGENTS.md`).
  * Multi-file support (`AgentInstructionsFileSummary[]`) with markdown detection and deprecation warnings when legacy `promptTemplate` or `bootstrapPromptTemplate` overrides are active.
* **Prompt Replay Hygiene:** `AgentConfigForm.tsx` explicitly warns operators: *"Prompt template is replayed on every heartbeat. Keep it compact and dynamic."*

### 3.3 Tool & Capability Permissions ("Permitted vs. Installed")
Paperclip separates **authorization** from **context-window injection**, solving the 3x–5x token bloat problem:
1. **Agent-Level Capability Flags (`agentPermissionsSchema`):**
   * `canCreateAgents: boolean` (default `false`)
   * `canCreateSkills: boolean` (default `true`)
   * `canAssignTasks: boolean` (computed via `AgentAccessState`: `simple_default | explicit_grant | agent_creator | ceo_role | none`)
2. **Trust Presets & Boundaries (`packages/shared/src/validators/trust-policy.ts`):**
   * `trustPreset` & `authorizationPolicy` (`lowTrustBoundarySchema`) restrict an untrusted/experimental bot to specific `projectIds`, `issueIds`, `allowedAgentIds`, `allowedSecretBindingIds`, `allowedToolClasses`, and force raw outputs into `"quarantined"` disposition until promoted.
   * `protectedAgentAuthorizationPolicySchema` (`blockAssignment: boolean`, `blockReason`) hard-blocks unauthorized task assignment to sensitive bots.
3. **Permitted vs. Installed Apps (`AgentToolsTab.tsx` & `packages/db/src/schema/tool_access.ts`):**
   * **Permitted (Policy Access):** Controlled by `toolProfiles`, `toolProfileBindings`, and `toolPolicies` (scoped by `agentId` or `actorType`). Grants *permission* to call a tool without loading its schema.
   * **Installed (Runtime Context):** Controlled by `toolConnectionInstalls` (per-agent or company-wide). Only **installed** apps inject tool definitions into the bot's context window on every run.
   * **Rate Limits & Risk Levels:** `toolCatalogEntries` and `toolRateLimits` enforce per-window call caps (`ToolRateLimitWindowKind`) and risk tiers (`ToolRiskLevel`).
4. **Scoped Agent API Keys (`agentApiKeyScopeSchema`):**
   * `standard`: full agent key.
   * `task_bridge`: strictly bounded to `projectIds`, `parentIssueIds`, and `allowedAssigneeAgentIds` (max 50 each).
   * `skill_test`: bounded to a single `issueId`.

### 3.4 Budget & Cost Caps
Implemented in `packages/db/src/schema/budget_policies.ts`, `budget_incidents.ts`, and `server/src/services/budgets.ts`:
* **Denormalized Agent Counters:** `agents.budgetMonthlyCents` and `agents.spentMonthlyCents` for fast UI reads.
* **Granular Policy Engine (`budget_policies`):**
  * `scopeType`: `"company" | "agent" | "project"`
  * `scopeId`: UUID of the target entity
  * `metric`: `"billed_cents"`
  * `windowKind`: `"calendar_month_utc" | "lifetime"`
  * `amount`: integer limit in cents (`0` = unlimited)
  * `warnPercent`: default `80` (triggers `"warning"` incident & notification)
  * `hardStopEnabled`: boolean (default `true`; triggers `"hard_stop"` incident, pauses scope, and cancels in-flight work via `cancelWorkForScope`)
* **Incident & Override Workflow (`budget_incidents`):**
  * Tracks `thresholdType`, `amountLimit`, `amountObserved`, `status` (`open | resolved | dismissed`), and optional `approvalId` so a human can approve a budget increase and unpause the bot.

### 3.5 Heartbeat, Schedule & Run Policy
Configured in `agents.runtimeConfig.heartbeat` (edited in `AgentConfigForm.tsx` lines 1920–2020) and `routines.ts`:
* **Interval Heartbeat:** `enabled: boolean`, `intervalSec: number` (default `300`s / 5 min).
* **Event-Driven Wakeups:** `wakeOnDemand: boolean` (default `true`; covers `wakeOnAssignment`, `wakeOnOnDemand`, `wakeOnAutomation` in `heartbeat-policy.ts`).
* **Concurrency & Backpressure:**
  * `cooldownSec: number` (default `10`s) — minimum gap between runs.
  * `maxConcurrentRuns: number` (default `AGENT_DEFAULT_MAX_CONCURRENT_RUNS = 20`).
* **Max-Turn Continuation (`maxTurnContinuation`):**
  * `enabled: boolean`, `maxAttempts: number`, `delayMs: number` — automatically schedules a continuation run if the agent hits its per-run turn limit before finishing.
* **Recurring Routines (`routines` & `routine_revisions`):**
  * Versioned scheduled tasks with `concurrencyPolicy` (e.g., `coalesce_if_active`), `catchUpPolicy` (e.g., `skip_missed`), `activityGatePolicy` (e.g., `always` vs. only when company/project has activity), and `variables` + `env` secrets.

### 3.6 Approval Gates
* **Hiring Gate:** `companies.requireBoardApprovalForNewAgents` puts newly created agents into `status = "pending_approval"` until a human approves the `approvals` row.
* **Pipeline Stage Review Gate (`pipelines.ts`):** Stage config supports `requireApproval: true` and `approver: { kind: "any_human" | "user" | "agent", id?: string }`.
* **Tool Action Gate (`tool_action_requests`):** High-risk MCP/external tool calls pause for explicit approval before execution.
* **Issue Execution & Review Policy:** `issues.reviewPolicy` and `issue_approvals` bind formal approvals directly to task completion.

### 3.7 Status, Pause, Kill Controls & Config Versioning
* **Lifecycle States (`AGENT_STATUSES`):** `active`, `paused`, `idle`, `running`, `error`, `pending_approval`, `terminated`.
* **Pause & Error Metadata:** `pauseReason` (`PauseReason`), `pausedAt`, `errorReason`.
* **Immutable Config Revisions (`agent_config_revisions`):** Every patch records `beforeConfig`, `afterConfig`, `changedKeys`, `source`, `createdByUserId` / `createdByAgentId`, and `rolledBackFromRevisionId`—enabling one-click config rollback in production.

### 3.8 Logs, Liveness & Run History
* **Run Ledger (`heartbeat_runs` & `heartbeat_run_events`):**
  Tracks `invocationSource` (`timer | assignment | on_demand | automation`), `triggerDetail` (`manual | ping | callback | system`), `processPid`, `processGroupId`, `usageJson`, `resultJson`, `logStore`, `logRef`, `logSha256`, `logCompressed`, `stdoutExcerpt`, `stderrExcerpt`, `processLossRetryCount`, `scheduledRetryAt`, and `livenessState` / `lastUsefulActionAt` / `nextAction`.
* **Cumulative State (`agent_runtime_state`):** Tracks `sessionId`, `stateJson`, `lastRunId`, `lastRunStatus`, `totalInputTokens`, `totalOutputTokens`, `totalCachedInputTokens`, and `totalCostCents`.
* **Live Streaming & Secret Redaction (`AgentDetail.tsx`):** Streams run events over WebSocket (`MAX_LIVE_EVENTS`, `MAX_LIVE_LOG_LINES`), paginates logs (`RUN_LOG_PAGE_BYTES = 256_000`), and redacts `SECRET_ENV_KEY_RE`, `JWT_VALUE_RE`, and home-directory usernames (`redactHomePathUserSegments`) before rendering.

---

## 4. Department Settings in Paperclip

Paperclip does not use a rigid, hard-coded `departments` table. Instead, it models departments as **composable organizational units** combining **Teams Catalog (`TEAM.md`)**, **Projects (`projects`)**, **Pipelines (`pipelines`)**, and **Org Hierarchy (`reportsTo`)**:

### 4.1 Department Definition (`@paperclipai/teams-catalog`)
* Defined declaratively via `TEAM.md` (`schema: "agentcompanies/v1"`, `packages/teams-catalog/src/types.ts`).
* Example: `content-machine` (`category: "content"`, `recommendedForCompanyTypes: ["agency", "marketing"]`) bundles:
  * A **Department Lead** (`manager: agents/content-lead/AGENTS.md`)
  * A **Department Backlog Project** (`projects/content-operations/PROJECT.md`)
  * **Recurring Routines** (`weekly-content-review`)
  * **Local/Catalog Skills** (`skills/content-calendar/SKILL.md`)
  * **Environment Secret Declarations** (`CatalogTeamEnvInputSummary`: `key`, `kind: "secret" | "plain"`, `requirement: "required" | "optional"`).

### 4.2 Department-Level Budgets
* Enforced via `budget_policies` with `scopeType = "project"` (or `"company"`), plus `issues.billingCode` for cost-center attribution.
* Projects carry their own `pauseReason` and `pausedAt` fields so hitting a department/project budget hard-stop freezes all work in that department without halting unrelated departments.

### 4.3 Routing Rules & Stage Automation (`pipelines`, `pipeline_stages`, `pipeline_transitions`)
* **Enforced State Machine:** `pipelines.enforceTransitions` restricts cases to explicit `pipeline_transitions` edges (`fromStageId -> toStageId`).
* **Stage Kinds:** `working`, `review`, `done`, `cancelled`.
* **Per-Stage Automation (`PipelineStageConfig` in `server/src/services/pipelines.ts`):**
  * `autonomy`: `"manual" | "suggest" | "auto"`
  * `automation`: `{ routineId, assigneeAgentId, titleTemplate, instructionsBody, projectId, projectWorkspaceId, executionWorkspacePreference, env }` — entering a stage automatically dispatches work to a specific specialized bot.
  * `breakdown`: `{ targetPipelineId, targetStageKey, ... }` — decomposes a parent case into child cases routed into another department's pipeline.
  * `requireChildrenTerminal` & `autoAdvanceOnChildrenTerminal`: blocks parent progression until all child bot tasks finish, then auto-advances.

### 4.4 Escalation Policies & Watchdogs
* **Interaction Resolver Governance (`companies.interactionResolverGovernance`):** Configures who can resolve each `IssueThreadInteractionKind` (e.g., `askUserQuestions`, `requestConfirmation`, `requestItemVerdicts`, `suggestTasks`).
* **Responsible Human Fallback:** `companies.defaultResponsibleUserId` and `issues.responsibleUserId` ensure every automated task has an accountable human owner when a bot is denied or blocked.
* **Watchdogs & Recovery (`task-watchdogs.ts`, `issue_recovery_actions`, `issues.monitorNextCheckAt`):** Periodically probes stalled issues/runs (`blockedTransitionAt`, `blockedOwnerNotifiedAt`), triggers recovery retries, or escalates to the responsible human.

### 4.5 Connected Channels, MCPs & Secrets
* **MCP Gateways (`tool_access.ts`):** `toolMcpGateways`, `toolMcpGatewayTokens` (scoped by context), `toolConnections` (OAuth/API-key/plugin), and `toolCatalogEntries`.
* **Scoped Environment Variables:** `projects.env`, `routines.env`, and `pipelineStages.config.automation.env` inject department-specific secrets (via `company_secrets` references) only into runs executing within that department/stage.

### 4.6 Team Hierarchy & Human Supervisors
* **Agent Chain of Command (`agents.reportsTo`):** Forms a directed tree from CEO -> Department Lead (e.g., CMO / ContentLead) -> Specialist Bots. `AgentDetail.chainOfCommand` and `orgChainHealth` validate that no ancestor in the chain is paused/errored.
* **Human RBAC (`company_memberships`, `principal_permission_grants`):** Maps human supervisors to company roles and explicit grants (`pipelines:write`, `approvals:decide`, etc.).

---

## 5. Automatic Task Assignment, Inter-Bot Collaboration & Feedback Loop

### 5.1 Automatic Task Routing (CEO / Department -> Specialist Bot)
1. **Capability-Based Planning & Pipeline Intake:** When a goal/case enters a department, either the CEO/Lead decomposes it (`issue_plan_decompositions` / `issues.parentId`) or a `pipeline_stage` automation fires with `assigneeAgentId` and `instructionsBody` (interpolated via `RoutineVariable` templates).
2. **Assignability & Trust Check (`agent-assignability.ts`):** Before assigning, Paperclip verifies the target bot is not `terminated`, is not blocked by `protectedAgent` policy, and passes `lowTrustBoundary` project/issue checks.
3. **Coalesced Wakeup (`agent_wakeup_requests`):** Assignment inserts a wakeup with `source: "assignment"` (or `"automation"`), `idempotencyKey`, and `coalescedCount` so rapid updates don't spawn duplicate concurrent runs.

### 5.2 Inter-Bot Collaboration & Handoffs
1. **Dependency Graph Wakeups (`issue_relations` + `issue-dependency-wakeups.ts`):**
   * Bot A works on Blocker Issue #1; Bot B's Issue #2 is `blocked` waiting on #1.
   * When Bot A marks #1 `done`, Paperclip emits a **level-triggered** wakeup (`issue_blockers_resolved:state:{dependentId}:{count}:{sha256(sortedBlockers + blockedTransitionAt)}`) to wake Bot B. Using `blockedTransitionAt` as a cycle stamp prevents stale historical wakes from suppressing future re-blocks.
2. **Structured Thread Interactions (`issue_thread_interactions`):**
   * Bots don't just post unstructured comments; they emit typed interactive cards (`askUserQuestions`, `requestConfirmation`, `requestItemVerdicts`, `suggestTasks`, `connectionIntent`).
   * Responses are tracked via `issue_question_response_deliveries` with strict idempotency keys (`question-response:...`) and automatically wake the waiting bot (`reason: "issue_commented"`).
3. **Pipeline Case Outputs (`pipeline_case_outputs.ts`):**
   * Each stage writes structured outputs (`pipeline_case_documents`, `issue_work_products`) that are summarized into a **Context Pack** (`PIPELINE_CONTEXT_PACK_EVENT_LIMIT = 20`) for the next bot in the pipeline.
4. **Max-Turn Continuation:** If a bot runs out of turns mid-handoff, `run-continuations.ts` schedules a follow-up run with `ISSUE_CONTINUATION_SUMMARY_DOCUMENT_KEY` preserving state.

### 5.3 Outcome Feedback Loop
* **Execution Telemetry -> Cost & Budget:** `heartbeatRuns.usageJson` feeds `cost_events`, updating `agent_runtime_state.totalCostCents`, `agents.spentMonthlyCents`, and `budget_policies` evaluation.
* **Liveness & Watchdogs:** `run-liveness.ts` classifies whether a run made useful progress (`lastUsefulActionAt`). Stalled tasks trigger `issue_recovery_actions` or escalate to `responsibleUserId`.
* **Quality & Training Signals:** `work_assessments`, `decision_training_examples`, and `feedback_votes` capture human/reviewer verdicts on bot outputs, closing the loop back to prompt/skill tuning.

---

## 6. How to Add This to `Ai-CEO`

`Ai-CEO` already has strong foundations (`REGISTRY` in `lib/agents/registry.ts`, `checkPolicy` in `lib/policy/check.ts`, `spendBlockedReason` in `lib/policy/budget.ts`, `workflows/task-run.ts`, `lib/mcp/`). Below are the exact integration points to bring Paperclip's production architecture into `Ai-CEO` incrementally. This is the original proposal; §0 says which parts were built and under what names.

### 6.1 Postgres Schema Additions (`supabase/migrations/`)
Add a new migration (after `20261207000000_marketing_intelligence.sql`):
1. **`agent_bots` table** (sub-agents within a department):
   * `id uuid pk`, `business_id uuid`, `department text` (`'marketing' | 'sales'`), `slug text`, `name text`, `role text`, `reports_to_bot_id uuid` (self-FK), `adapter_type text default 'claude_cli'`, `model_profile jsonb` (`{ default_model, cheap_model, cheap_enabled }`), `instructions_md text`, `capabilities text`, `heartbeat_config jsonb` (`{ enabled, interval_sec, wake_on_demand, cooldown_sec, max_concurrent_runs }`), `permissions jsonb` (`{ can_assign_tasks, trust_preset, allowed_tools }`), `status text default 'idle'` (`idle | running | paused | error | pending_approval`), `pause_reason text`, `paused_at timestamptz`, `last_heartbeat_at timestamptz`.
2. **`budget_policies` & `budget_incidents` tables** (replacing the flat `budgets` daily-only check while keeping backward compatibility):
   * `scope_type` (`'business' | 'department' | 'bot' | 'campaign'`), `scope_id text`, `window_kind` (`'daily_utc' | 'monthly_utc' | 'lifetime'`), `amount_usd numeric`, `warn_percent int default 80`, `hard_stop_enabled boolean default true`.
3. **`bot_runs` table** (analogous to `heartbeat_runs`):
   * `id uuid pk`, `business_id uuid`, `bot_id uuid`, `task_id uuid`, `invocation_source text`, `status text`, `model_used text`, `input_tokens int`, `output_tokens int`, `cost_usd numeric`, `liveness_state text`, `started_at timestamptz`, `finished_at timestamptz`, `error text`.
4. **`tasks` table additions**:
   * `assigned_bot_id uuid references agent_bots(id)`, `parent_task_id uuid references tasks(id)`, `blocked_by_task_ids uuid[]`, `responsible_member_id uuid references team_members(id)`, `escalation_at timestamptz`.
5. **`mcp_servers` table addition** (`supabase/migrations/20261125100000_mcp_servers.sql`):
   * `installed_bot_ids uuid[]` (separating **permitted** at department level from **installed** in a specific bot's context).

### 6.2 `REGISTRY` & Department Extensions (`lib/agents/registry.ts`)
* Extend `DepartmentDef` with optional `bots?: Record<string, BotDef>` and `supervisorRole?: string`:
  * Keep `marketing` and `sales` as top-level departments so `CEO` planning, `PUBLIC_TOOLS`, and `departmentFor()` remain intact.
  * Define specialist bots inside `marketing.bots` (e.g., `seo_writer`, `lifecycle_marketer`, `community_manager`, `intel_analyst`) with scoped `toolNames` (a subset of `marketing.tools`) and `cheapModel` eligibility for routine/triage tasks.

### 6.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`)
* **`lib/policy/budget.ts`:** Upgrade `spendBlockedReason(businessId, agent, botId?, campaignId?)` to evaluate `budget_policies` across all 4 scopes (`business`, `department`, `bot`, `campaign`), emit `budget_incidents` at `warn_percent` (80%), and auto-pause the scope + log an event at 100% when `hard_stop_enabled = true`.
* **`lib/policy/check.ts`:** Add bot-level `trust_preset` and `allowed_tools` checks before `evaluateRules()`, and fallback to `responsible_member_id` (from `team_members`) when a task is denied or needs expert sign-off.

### 6.4 Durable Workflows (`workflows/`)
* **`workflows/task-run.ts`:**
  * Add `cooldownSec` and `maxConcurrentRuns` guards before `runDeptTask(taskId)` flips a task to `running`.
  * On task completion (`done`), query `tasks` where `blocked_by_task_ids @> ARRAY[taskId]` and enqueue `runSingleTaskWorkflow` for unblocked downstream bot tasks (Paperclip's `issue-dependency-wakeups` pattern).
* **New `workflows/heartbeat.ts`:**
  * Periodic Vercel Workflow / cron-triggered sweep that checks `agent_bots` with `heartbeat_config.enabled = true`, respects `cooldown_sec` and `budget_policies`, and triggers `bot_runs` for queued/monitored tasks or watchdogs for stalled `running` tasks.

### 6.5 Connectors & MCP Context Hygiene (`lib/mcp/agent-tools.ts`)
* Update `mcpToolsFor(businessId, agent, botId?)` to filter not only by `permission !== "blocked"`, but also by whether the MCP server is **installed** for that `botId`. Permitted-but-uninstalled MCPs remain callable only via explicit escalation or remain excluded from the prompt's tool schema list—cutting token bloat by 3x–5x.

### 6.6 UI Pages (`app/`)
* **`/agents` (`app/agents/page.tsx`):** Add a **Bot Drawer / Detail View** mirroring Paperclip's `AgentDetail.tsx` with tabs for: *Instructions & Model Profile*, *Tools (Permitted vs. Installed)*, *Run Policy (Heartbeat, Cooldown, Concurrency)*, *Budget & Spend*, and *Live Run Logs*.
* **`/rules` (`app/rules/page.tsx`):** Upgrade the Budgets panel to support scoped `budget_policies` (Business / Department / Bot / Campaign), 80% warning thresholds, and `budget_incidents` resolution.
* **`/team` (`app/team/page.tsx`):** Map human supervisors (`team_members`) to departments and fallback `responsible_member_id` escalation targets.

---

## 7. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Paperclip Mitigation | `Ai-CEO` Guardrail |
|---|---|---|
| **Runaway Multi-Bot Loops** | `cooldownSec`, `maxConcurrentRuns`, `requestDepth`, `issue-rewake-throttle.ts`, hard-stop `budget_policies` | Enforce `max_replan_depth` on `checkAndReplan` + per-bot `cooldown_sec` + `hard_stop_enabled` budget circuit breaker |
| **Tool-Schema Token Bloat** | Permitted vs. Installed separation (`AgentToolsTab.tsx`), `modelProfiles.cheap` | Filter `mcpToolsFor` by `installed_bot_ids`; route triage/heartbeat sweeps to `cheap` model profile |
| **Unapproved Public Actions** | `approvals`, `pipelineStages.config.requireApproval`, `tool_action_requests` | Keep `PUBLIC_TOOLS` + `checkPolicy()` Publish Gate + `claims_library` substantiation mandatory for all bots |
| **Secret Leakage in Logs** | `SECRET_ENV_KEY_RE`, `JWT_VALUE_RE`, `redactHomePathUserSegments` in UI & log store | Scrub `bot_runs` stdout/stderr and `events.payload` before persisting or rendering in `/agents` |
| **Stalled / Orphaned Handoffs** | `task-watchdogs.ts`, `run-liveness.ts`, `blockedTransitionAt` cycle keys | Add `escalation_at` watchdog sweep in `workflows/heartbeat.ts` notifying `responsible_member_id` |

---

## 8. Phased Implementation Roadmap (MVP -> Production)

Status (2026-12-11): Phase 1 budgets are done (without `installed_bot_ids` or a cheap model profile). Phase 2 is done in the `marketing_bot_configs` form (six bots with scoped tools and a per-bot settings page) without `bot_runs`. Phase 3 is not started.

1. **Phase 1 — Budget & Context Hygiene (Low Risk, High ROI):**
   * Add `budget_policies` (80% warn + 100% hard-stop) and `installed_bot_ids` on `mcp_servers`.
   * Expose `modelProfiles.cheap` in `lib/agents/claude-cli.ts` for routine/triage tasks.
2. **Phase 2 — Sub-Department Bots & Run Ledger:**
   * Add `agent_bots` and `bot_runs` tables; split `marketing` in `REGISTRY` into specialist sub-bots (`seo_writer`, `lifecycle_marketer`, `community_manager`, `intel_analyst`) with scoped tool lists.
   * Add `AgentDetail` configuration UI on `/agents` (instructions, tools, pause/kill, run history).
3. **Phase 3 — Dependency Handoffs, Heartbeats & Watchdogs:**
   * Add `parent_task_id` and `blocked_by_task_ids` to `tasks` with automatic downstream wakeup in `workflows/task-run.ts`.
   * Deploy `workflows/heartbeat.ts` for scheduled heartbeats, `cooldown_sec` enforcement, and stalled-task escalation to `team_members`.

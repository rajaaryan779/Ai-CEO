<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Ai-CEO — AI Agent Project Guide

**Ai-CEO** is an AI operating team console for a startup (seeded with **OyeLabs**, `oyelabs.com`): a human founder submits a business objective, an AI CEO turns it into concrete tasks, department agents (**Marketing** and **Sales**) execute them through a code-enforced policy engine and publish gate, a world-model simulator / KPI intake tracks metrics, and executive reviewers (**CFO**, **COO**, **Chief of Staff**) report on company health.

Read [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md), [`STEVE_PLAN.md`](STEVE_PLAN.md), and [`docs/departments/`](docs/departments/) for product principles, visual design ("Ember"), and department specs.

---

## Knowledge Graph (Graphify)

This repository includes a pre-built Graphify knowledge graph in `graphify-out/`.

- **Start here before broad searches**: read `graphify-out/GRAPH_REPORT.md` for god nodes, communities, and cross-module connections.
- **Query the graph**:
  - `graphify query "<question>"` — BFS context retrieval
  - `graphify query "<question>" --dfs` — trace an execution path
  - `graphify explain "<symbol>"` — node details and neighbors
  - `graphify path "<A>" "<B>"` — shortest path between two entities
- **Keep it current**: after modifying code or docs, run `graphify update .` (incremental, AST-only for code changes).

---

## Tech Stack

- **Framework**: Next.js 16.4 (App Router, Turbopack) + React 19 + TypeScript
- **UI**: Tailwind CSS v4 (`@tailwindcss/turbopack`), `shadcn` / `@base-ui/react`, `lucide-react`, `motion`
- **Database & Realtime**: Supabase (Postgres, full-text search, Realtime), local via Supabase CLI + Docker (`supabase/migrations/`, `supabase/seed.sql`)
- **Durable Workflows**: Vercel `workflow` (`withWorkflow` in `next.config.ts`, `"use workflow"` / `"use step"` in `workflows/*.ts`)
- **Agent Runtime**: Claude Code CLI headless mode (`claude -p --output-format json`) wrapped in `lib/agents/claude-cli.ts` (`generateJson`, `generateText`) with Zod schemas (`lib/agents/schemas.ts`)
- **MCP Integration**: `@modelcontextprotocol/sdk` (`lib/mcp/*`) supporting stdio, HTTP/API-key, and OAuth-connected external servers

---

## Architecture & Core Flows

### 1. Department Registry (`lib/agents/registry.ts`)
`REGISTRY` is the **single source of truth** for department agents (`marketing`, `sales`):
- Defines `summary`, `role`, `customerFacing`, and `tools` (each with `params`, `run`, and optional `public: true`).
- `CEO` planning, department `ACTION_SHAPE` schemas, `PUBLIC_TOOLS` scope matching, recommendation routing (`departmentFor`), and the `/agents` UI all derive from `REGISTRY`.

### 2. Planning & Execution Loop
1. **Objective → Plan**: `planForObjective` (`lib/agents/ceo.ts`) loads business profile, latest KPIs, top lessons, knowledge search hits (`searchKnowledge`), team roster, and optional campaign brief, then calls `generateJson(PlanSchema, ...)` to insert 1–5 `queued` tasks (for `marketing`, `sales`, or `human`).
2. **Task Execution**: `workflows/task-run.ts` (`runObjectiveWorkflow`, `runSingleTaskWorkflow`) executes `runDeptTask(taskId)` (`lib/agents/department.ts`) inside durable `"use step"` wrappers:
   - Loads `deptWithMcp(agent, businessId)` so connected MCP tools are available alongside built-in tools.
   - Calls `chooseAction` (`generateJson`) to select `{ tool, params, reasoning }`.
   - Calls `checkPolicy(businessId, agent, tool, params, taskId, mcp)` (`lib/policy/check.ts`).
   - Outcomes:
     - `deny`: logs `policy_denied` and marks task failed/blocked.
     - `require_approval`: moves task to `needs_approval` and starts `approvalTimerWorkflow(taskId)` (durable `sleep` until `approvalDeadline`, then `expireApproval`).
     - `allow`: runs the tool, logs `tool_result`, nudges KPIs (`lib/world/simulate.ts`), and evaluates prediction accuracy (`evaluateTask` in `lib/agents/evaluator.ts`).
3. **Approval & Replanning**: Approving a held task triggers `approveTaskWorkflow` -> `resolveApproval(taskId, true)`. After task completion/approval, `checkAndReplan` checks if the outcome score is `<= 0.35` and triggers `replan_triggered` -> `planForObjective`.

### 3. Policy Engine & Publish Gate (`lib/policy/`)
- `evaluateRules` (`lib/policy/rules.ts`): Evaluates `policies` rows by scope (`all`, `department:<id>`, `tool:<name>`, `public`, MCP scopes) and limits (`max_amount_usd`, `banned_phrases`, `max_discount_pct`).
- `checkPolicy` (`lib/policy/check.ts`): For any tool with `public: true` (or MCP server with `publishes: true`), enforces the **Publish Gate**:
  - Requires a saved `content_items` draft (`content_id`) so text can be inspected before approval/publishing.
  - Updates `content_items.status` (`blocked` | `in_review` | `approved`) and logs a `publish_gate` event.
- `spendBlockedReason` (`lib/policy/budget.ts`): Enforces the daily model-spend cap (`DAILY_COST_CAP_USD`) and optional per-agent budgets.
- `expert-review.ts` & `sign-off.ts`: Handles regulated-business expert reviewer sign-off before publishing.

### 4. Executives, Campaigns, Knowledge & Sales
- **Executives** (`lib/agents/executives.ts`, `workflows/executives.ts`): `cfo`, `coo`, `chief_of_staff`, plus `marketing` weekly review. All numeric facts are computed deterministically in TypeScript/SQL before passing to `generateJson(ReportSchema, ...)`.
- **Campaigns** (`lib/campaigns/flow.ts`, `lib/campaigns/math.ts`, `workflows/campaign.ts`): Campaign briefs -> founder approval -> linked objective + durable mid-point and end-date readout workflows.
- **Knowledge & Lessons** (`lib/knowledge/search.ts`, `lib/agents/lessons.ts`, `workflows/lessons.ts`): Postgres full-text search over `documents` (`brand`, `messaging`, `playbook`, `faq`, etc.) plus distilled vs. templated lessons.
- **Sales Pipeline** (`lib/sales/pipeline.ts`, `lib/sales/score.ts`, `lib/sales/stages.ts`): Contacts with `consent_basis`, lead scoring, and 6-stage deal progression with observable exit criteria.

---

## Directory Map

| Path | Purpose |
|---|---|
| `app/` | Next.js App Router pages (`/`, `/agents`, `/campaigns`, `/company`, `/connections`, `/data`, `/knowledge`, `/pipeline`, `/rules`, `/team`) and `app/api/` route handlers |
| `components/` | Dashboard UI components (`shadcn`/base-ui, `org-map.tsx`, `spotlight.tsx`, `theme-toggle.tsx`, etc.) |
| `lib/agents/` | `registry.ts`, `ceo.ts`, `department.ts`, `claude-cli.ts`, `executives.ts`, `evaluator.ts`, `lessons.ts`, `recommendations.ts`, `human.ts`, `roster.ts`, `schemas.ts`, `usage.ts`, `colors.ts` |
| `lib/policy/` | `check.ts`, `rules.ts`, `scopes.ts`, `budget.ts`, `approvals.ts`, `expert-review.ts`, `sign-off.ts` |
| `lib/tools/` | Built-in department tool implementations (`marketing.ts`, `sales.ts`) |
| `lib/connectors/` | External integrations (`wordpress.ts`, `linkedin.ts`, `email.ts`, `community.ts`, `unsubscribe.ts`) — dry-run when env keys are unset |
| `lib/mcp/` | MCP client, server config, OAuth (`oauth.ts`), and agent tool adapter (`agent-tools.ts`, `names.ts`) |
| `lib/campaigns/` | Campaign lifecycle & math (`flow.ts`, `math.ts`) |
| `lib/company/` | Company profile parsing & runway helpers (`profile.ts`) |
| `lib/kpis/` | KPI metric definitions, CSV parser, intake & ingestion (`metrics.ts`, `csv.ts`, `intake.ts`, `ingest.ts`) |
| `lib/knowledge/` | Document kinds & FTS search (`kinds.ts`, `search.ts`) |
| `lib/marketing/` | Marketing weekly review facts & SEO helpers (`review.ts`, `seo.ts`) |
| `lib/sales/` | Pipeline, lead scoring, stage rules (`pipeline.ts`, `score.ts`, `stages.ts`) |
| `lib/supabase/` | `server.ts` and `admin.ts` (service-role client for `mcp_oauth`, etc.) |
| `lib/world/` | `simulate.ts` (MVP KPI simulator) |
| `workflows/` | Durable Vercel workflows (`task-run.ts`, `campaign.ts`, `executives.ts`, `lessons.ts`) |
| `supabase/` | `config.toml`, `migrations/*.sql`, `seed.sql` |
| `docs/departments/` | Department specs (`marketing.md`, `sales.md`) |
| `scripts/` | Local dev utilities (`mcp-test-server.mjs`) |
| `graphify-out/` | Graphify knowledge graph (`graph.json`, `GRAPH_REPORT.md`, `graph.html`, `manifest.json`) |

---

## Conventions & Verification

1. **Numbers come from code, not the model**: Never ask the LLM to invent KPIs, spend totals, or counts. Compute facts in TypeScript/SQL and pass them into prompts.
2. **Public actions require draft → gate → approve → publish**: Never create a tool that both writes and publishes without going through `content_items` and `checkPolicy`.
3. **Preserve UI/Brand**: Follow `DESIGN.md` (Ember dark theme, `#09090b` ground, `#dc2626` primary crimson, `#f59e0b` amber for founder attention) and keep the UI business-agnostic.
4. **Unit checks**: Many `lib/` modules have colocated `*.check.mjs` verification scripts (e.g., `node lib/policy/rules.check.mjs`, `node lib/sales/stages.check.mjs`, `node lib/marketing/seo.check.mjs`). Run relevant `*.check.mjs` scripts, `npm run lint`, and `npm run build` after changes.
5. **Local Supabase**: `npx supabase start` and `npx supabase db reset` (wipes and reseeds OyeLabs demo data).

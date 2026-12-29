<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Ai-CEO — AI Agent Project Guide

**Ai-CEO** is an AI operating team console for a startup (seeded with **Rivah**, from its public website and LinkedIn page): a human founder submits a business objective, an AI CEO turns it into concrete tasks, department agents (**Marketing** and **Sales**) execute them through a code-enforced policy engine and publish gate, a world-model simulator / KPI intake tracks metrics, and executive reviewers (**CFO**, **COO**, **Chief of Staff**) report on company health.

Read [`PRODUCT.md`](PRODUCT.md), [`DESIGN.md`](DESIGN.md), [`STEVE_PLAN.md`](STEVE_PLAN.md), and [`docs/departments/`](docs/departments/) for product principles, visual design ("Ember"), and department specs. Subsystem docs: [`docs/knowledge-rag.md`](docs/knowledge-rag.md) (RAG / knowledge graph backend), [`docs/knowledge-ui.md`](docs/knowledge-ui.md) (knowledge base UI), [`docs/intelligence-bot.md`](docs/intelligence-bot.md) (Marketing's research bot and web search), [`docs/seo-bot.md`](docs/seo-bot.md) (Marketing's SEO / GEO / AEO bot), [`docs/meta-ads-reporting.md`](docs/meta-ads-reporting.md) (read-only Meta Ads report).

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
- **Database**: Supabase (Postgres, full-text search, pgvector), read only by the server (pages refresh every 10 seconds) — local via Supabase CLI + Docker, or a hosted project with `supabase/migrations/*.sql` applied by hand in the SQL editor (`supabase/seed.sql` for demo data)
- **Background jobs**: routes call `enqueue(job)` (`lib/jobs/queue.ts`); `lib/jobs/run.ts` runs it after the response locally, or in a Netlify background function. Timed work (expired approvals, campaign readouts, daily monitoring) is `lib/jobs/sweep.ts`, every 15 minutes. Jobs are not durable: a restart ends the one that is running
- **Sign-in**: every page calls `requirePageSession()` and every route handler is wrapped in `guarded()` (`lib/auth/`); `npm test` fails for one that is not. See [`docs/security.md`](docs/security.md)
- **Agent Runtime**: Claude Code CLI headless mode (`claude -p --output-format json`) wrapped in `lib/agents/claude-cli.ts` (`generateJson`, `generateText`) with Zod schemas (`lib/agents/schemas.ts`). `lib/agents/llm-adapter.ts` (`resolveAgentModelConfig`, `generateJsonForAgent`) routes an agent to its own provider (Anthropic, OpenAI-compatible, Gemini) when it has a saved API key — in Supabase or the local fallback store `.local-data/agent-store.json` (`lib/agents/local-store.ts`) — and otherwise falls back to `claude -p`
- **Knowledge / RAG**: local embeddings with `@huggingface/transformers` (`Xenova/bge-small-en-v1.5`, 384-d, model cached in `.local-data/models`), document extraction with `unpdf`, `mammoth`, `@mozilla/readability` + `linkedom`; these native/heavy packages are listed in `serverExternalPackages` in `next.config.ts`
- **Web search**: provider chain in `lib/intelligence/web-search.ts` (OpenSERP → SearXNG → Serper → Brave → Tavily → keyless HTML engines → `claude -p`); a local SearXNG is auto-started by `instrumentation.ts` → `lib/intelligence/searxng-autostart.ts`
- **MCP Integration**: `@modelcontextprotocol/sdk` (`lib/mcp/*`) supporting stdio, HTTP/API-key, and OAuth-connected external servers

---

## Architecture & Core Flows

### 1. Department Registry (`lib/agents/registry.ts`)
`REGISTRY` is the **single source of truth** for department agents (`marketing`, `sales`):
- Defines `summary`, `role`, `customerFacing`, and `tools` (each with `params`, `run`, and optional `public: true`).
- `CEO` planning, department `ACTION_SHAPE` schemas, `PUBLIC_TOOLS` scope matching, recommendation routing (`departmentFor`), and the `/agents` UI all derive from `REGISTRY`.

### 2. Planning & Execution Loop
1. **Objective → Plan**: `planForObjective` (`lib/agents/ceo.ts`) loads business profile, the company situation (`companySituation`), top lessons, knowledge hits (`retrieveKnowledge`), team roster, and optional campaign brief, then calls `generateJsonForAgent(..., PlanSchema, ...)` (the CEO's own model key if it has one) to insert 1–5 `queued` tasks (for `marketing`, `sales`, or `human`).
2. **Task Execution**: `workflows/task-run.ts` (`runObjectiveWorkflow`, `runSingleTaskWorkflow`) executes `runDeptTask(taskId)` (`lib/agents/department.ts`) as a background job:
   - Loads `deptWithMcp(agent, businessId)` so connected MCP tools are available alongside built-in tools.
   - Calls `chooseAction` (`generateJsonForAgent`) to select `{ tool, params, reasoning }`.
   - Calls `checkPolicy(businessId, agent, tool, params, taskId, mcp)` (`lib/policy/check.ts`).
   - Outcomes:
     - `deny`: logs `policy_denied` and marks task failed/blocked.
     - `require_approval`: moves task to `needs_approval`; the sweep expires it after the business's time limit and lets the CEO review the goal.
     - `allow`: runs the tool, logs `tool_result`, nudges KPIs (`lib/world/simulate.ts`), and evaluates prediction accuracy (`evaluateTask` in `lib/agents/evaluator.ts`).
3. **Approval & Replanning**: Approving a held task triggers `approveTaskWorkflow` -> `resolveApproval(taskId, true)`. After task completion/approval, `checkAndReplan` checks if the outcome score is `<= 0.35` and triggers `replan_triggered` -> `planForObjective`.
4. **Report → Review → next round**: every task that ends, done or failed, is reported to the CEO (`reportToCeo` in `lib/agents/ceo-reports.ts`, event `department_report_to_ceo`). When none of a goal's tasks are open, `reviewObjective` (`lib/agents/ceo-review.ts`) reads the results and the latest deliverables and names what is lagging, then closes the goal (`met`), queues 1–3 more tasks, or asks the founder. The decision rules are pure code in `lib/agents/ceo-loop.ts`: a goal with a tracked KPI is only met when the real (non-simulated) number reaches the target, and the CEO starts at most `MAX_CEO_ROUNDS` rounds on its own. The founder can force a review from the CEO's page (`/agents/ceo`, `components/ceo-desk.tsx`, `POST /api/objectives/[id]/review`), with an optional `note` that answers the CEO's question. The standing "Direct Agent Delegations" and follow-ups buckets are never reviewed. Planning, review and CEO chat all read the same `companySituation` (`lib/agents/ceo-context.ts`): KPIs, goals, department workload, executive and department reports, connected tools. Work delegated to the CFO, COO or Chief of Staff becomes a CEO plan.

### 3. Policy Engine & Publish Gate (`lib/policy/`)
- `evaluateRules` (`lib/policy/rules.ts`): Evaluates `policies` rows by scope (`all`, `department:<id>`, `tool:<name>`, `public`, MCP scopes) and limits (`max_amount_usd`, `banned_phrases`, `max_discount_pct`).
- `checkPolicy` (`lib/policy/check.ts`): For any tool with `public: true` (or MCP server with `publishes: true`), enforces the **Publish Gate**:
  - Requires a saved `content_items` draft (`content_id`) so text can be inspected before approval/publishing.
  - Updates `content_items.status` (`blocked` | `in_review` | `approved`) and logs a `publish_gate` event.
- `spendBlockedReason` (`lib/policy/budget.ts`): Enforces the daily model-spend cap (`DAILY_COST_CAP_USD`) and optional per-agent budgets.
- `expert-review.ts` & `sign-off.ts`: Handles regulated-business expert reviewer sign-off before publishing.

### 4. Executives, Campaigns, Knowledge & Sales
- **Executives** (`lib/agents/executives.ts`, `workflows/executives.ts`): `cfo`, `coo`, `chief_of_staff`, plus `marketing` weekly review. All numeric facts are computed deterministically in TypeScript/SQL before passing to `generateJsonForAgent(..., ReportSchema, ...)` with the executive's own model config.
- **Campaigns** (`lib/campaigns/flow.ts`, `lib/campaigns/math.ts`, `lib/jobs/sweep.ts`): Campaign briefs -> founder approval -> linked objective + mid-point check and end-date readout, run by the sweep.
- **Knowledge (RAG + graph + CAG)** (`lib/knowledge/`): uploads and agent outputs go through `extract.ts` → `ingest.ts` → `chunk.ts` → `embed.ts` (local 384-d vectors in `document_chunks`) → `graph.ts` (LightRAG-style `kg_entities` / `kg_relations` / `kg_mentions`, built with the owning agent's model). `retrieve.ts` does hybrid search (full-text + vectors fused with RRF, plus one graph hop) and `cag.ts` builds a stable, cacheable knowledge pack; both are used by `ceo.ts`, `department.ts` and agent chat. Scopes are `company`, `dept:<x>` and `agent:<key>`. API: `app/api/knowledge/{documents,reindex,search,graph}`; UI: `components/knowledge/knowledge-base.tsx` (Overview Database tab, `/knowledge`, Marketing "Database & RAG", each agent's Documents tab). `search.ts` keeps the old `search_documents` full-text fallback. Details: [`docs/knowledge-rag.md`](docs/knowledge-rag.md), [`docs/knowledge-ui.md`](docs/knowledge-ui.md).
- **Lessons** (`lib/agents/lessons.ts`, `workflows/lessons.ts`): distilled vs. templated lessons.
- **Marketing bots & Intelligence Bot** (`lib/marketing/bots.ts`, `lib/marketing/skills/*.md`): Marketing runs as six bots (`intel`, `seo`, `creative`, `scheduler`, `publisher`, `analytics`) inside the `marketing` registry entry. The Content & Creative Bot is `lib/tools/creative.ts` with its rules in `lib/marketing/creative.ts`; the Planner & Scheduler Bot is `lib/tools/scheduler.ts` with its rules in `lib/marketing/calendar.ts` (scheduling never publishes; due posts always wait for approval). The Intelligence Bot's tools live in `lib/tools/intelligence.ts` and `lib/tools/intelligence-signals.ts`, backed by `lib/intelligence/*` (crawler, web search, competitor report, keywords, pricing, site changes, news, community, hiring, URL safety, deliverables in `.local-data/deliverables/`). Details: [`docs/intelligence-bot.md`](docs/intelligence-bot.md). The SEO Bot's tools live in `lib/tools/seo.ts` over the pure rules in `lib/seo/*`; details: [`docs/seo-bot.md`](docs/seo-bot.md). Every marketing bot has the same tabs, and every tool can be run by hand from the Work tab; a new tool needs a form there (`lib/marketing/tool-forms.ts`, checked by `bots.check.mjs`; `/api/marketing/bots/[botId]/run`) or with `node scripts/run-tool.mjs`.
- **Sales Pipeline** (`lib/sales/pipeline.ts`, `lib/sales/score.ts`, `lib/sales/stages.ts`): Contacts with `consent_basis`, lead scoring, and 6-stage deal progression with observable exit criteria.

---

## Directory Map

| Path | Purpose |
|---|---|
| `app/` | Next.js App Router pages (`/`, `/agents`, `/agents/[id]`, `/campaigns`, `/company`, `/connections`, `/data`, `/departments/marketing` (+ `/agents/[botId]`), `/knowledge`, `/pipeline`, `/rules`, `/team`) and `app/api/` route handlers (incl. `api/knowledge/*`, `api/agents/[agentKey]/{chat,config,secret}`, `api/marketing/*`) |
| `components/` | Dashboard UI components (`shadcn`/base-ui, `org-map.tsx`, `spotlight.tsx`, `theme-toggle.tsx`, `agent-chat-panel.tsx`, etc.); `components/knowledge/` (knowledge base UI), `components/marketing/` (Marketing office, agent detail, Database & RAG tab) |
| `lib/agents/` | `registry.ts`, `ceo.ts`, `ceo-review.ts`, `ceo-loop.ts`, `ceo-reports.ts`, `ceo-context.ts`, `department.ts`, `claude-cli.ts`, `llm-adapter.ts`, `llm-endpoints.ts`, `provider-error.ts`, `provider-retry.ts` (waits out a busy provider), `prompt-cache.ts`, `local-store.ts`, `chat.ts`, `session.ts`, `priority.ts`, `executives.ts`, `evaluator.ts`, `lessons.ts`, `recommendations.ts`, `human.ts`, `roster.ts`, `schemas.ts`, `usage.ts`, `colors.ts` |
| `lib/policy/` | `check.ts`, `rules.ts`, `scopes.ts`, `budget.ts`, `approvals.ts`, `expert-review.ts`, `sign-off.ts` |
| `lib/tools/` | Built-in department tool implementations (`marketing.ts`, `sales.ts`, `intelligence.ts`, `intelligence-signals.ts`, `seo.ts`) |
| `lib/seo/` | SEO Bot rules: page parsing, audit, GEO/AEO scores, keyword mapping and briefs, JSON-LD, Google APIs, own AI answer engine for citations, brand mentions, content quality |
| `lib/intelligence/` | Intelligence Bot internals: `crawler.ts`, `web-search.ts`, `searxng-autostart.ts`, `competitor-report.ts`, `keywords.ts`, `pricing.ts`, `site-changes.ts`, `news.ts`, `community.ts`, `hiring.ts`, `url-safety.ts`, `deliverables.ts`, etc. |
| `lib/connectors/` | External integrations (`wordpress.ts`, `linkedin.ts`, `email.ts`, `community.ts`, `unsubscribe.ts`) — dry-run when env keys are unset |
| `lib/mcp/` | MCP client, server config, OAuth (`oauth.ts`), and agent tool adapter (`agent-tools.ts`, `names.ts`) |
| `lib/campaigns/` | Campaign lifecycle & math (`flow.ts`, `math.ts`) |
| `lib/company/` | Company profile parsing & runway helpers (`profile.ts`) |
| `lib/kpis/` | KPI metric definitions, CSV parser, intake & ingestion (`metrics.ts`, `csv.ts`, `intake.ts`, `ingest.ts`) |
| `lib/knowledge/` | Local RAG + knowledge graph + CAG: `extract.ts`, `chunk.ts`, `embed.ts`, `ingest.ts`, `graph.ts`, `retrieve.ts`, `cag.ts`, `core.ts` (pure helpers), `search.ts` (FTS fallback), `kinds.ts` |
| `lib/marketing/` | Marketing bots, workspace and skills (`bots.ts`, `bot-skills.ts`, `skills/*.md`, `workspace.ts`), weekly review & SEO (`review.ts`, `seo.ts`), `claims.ts`, `rag.ts`, `model-discovery.ts`, `connector-schemas.ts` |
| `lib/sales/` | Pipeline, lead scoring, stage rules (`pipeline.ts`, `score.ts`, `stages.ts`) |
| `lib/supabase/` | `server.ts` and `admin.ts` (service-role client for `mcp_oauth`, etc.) |
| `lib/world/` | `simulate.ts` (MVP KPI simulator) |
| `workflows/` | Multi-step agent runs, started by `lib/jobs/run.ts` (`task-run.ts`, `executives.ts`, `lessons.ts`, `intelligence.ts`) |
| `instrumentation.ts` | Server start hook; auto-starts local SearXNG (90 s later in development, or on the first search, so it does not slow the first compile) |
| `proxy.ts` | Answers `HEAD /` uptime checks without rendering the home page |
| `supabase/` | `config.toml`, `migrations/*.sql`, `seed.sql` |
| `docs/` | Department specs (`departments/`), Marketing growth specs (`marketing-growth/`), subsystem docs (`knowledge-rag.md`, `knowledge-ui.md`, `intelligence-bot.md`), plans (`superpowers/plans/`) |
| `scripts/` | Local dev utilities (`mcp-test-server.mjs`) |
| `.local-data/` | Git-ignored runtime data: `agent-store.json` (local agent keys/chat fallback), `models/` (embedding model cache), `deliverables/` |
| `graphify-out/` | Graphify knowledge graph (`graph.json`, `GRAPH_REPORT.md`, `graph.html`, `manifest.json`) |

---

## Conventions & Verification

1. **Numbers come from code, not the model**: Never ask the LLM to invent KPIs, spend totals, or counts. Compute facts in TypeScript/SQL and pass them into prompts.
2. **Public actions require draft → gate → approve → publish**: Never create a tool that both writes and publishes without going through `content_items` and `checkPolicy`.
3. **Preserve UI/Brand**: Follow `DESIGN.md` (Ember dark theme, `#09090b` ground, `#dc2626` primary crimson, `#f59e0b` amber for founder attention) and keep the UI business-agnostic.
4. **Unit checks**: Many `lib/` modules have colocated `*.check.mjs` verification scripts (e.g., `node lib/policy/rules.check.mjs`, `node lib/sales/stages.check.mjs`, `node lib/knowledge/knowledge.check.mjs`, `node lib/intelligence/research.check.mjs`). They import `.ts` files directly (Node's type stripping; `allowImportingTsExtensions` in `tsconfig.json`). Run relevant `*.check.mjs` scripts, `npm run lint`, and `npm run build` after changes.
5. **Supabase**: locally, `npx supabase start` and `npx supabase db reset` (wipes and loads the Rivah demo company). On a hosted project, apply new files from `supabase/migrations/` by hand in the SQL editor (the newest, `20261219*`, add lesson scoping, outcome columns and proposed claims). **Leave `20261227000000_lock_down.sql` alone on a database the team shares** until everyone has this code and the service role key: older copies stop working the moment it runs. It runs last, and again after any later migration.
6. **Environment**: secrets live in `.env.local` (never commit; names in `.env.example`). `SESSION_SECRET` and `ALLOWED_EMAILS` turn sign-in on: required for a build or a hosted app, and `npm run dev` without them has no sign-in. Besides Supabase keys, optional: `SEARXNG_URL` / `SEARXNG_PYTHON` / `SEARXNG_LAUNCHER` / `SEARXNG_AUTOSTART`, `OPENSERP_BASE_URL`, `SERPER_API_KEY`, `BRAVE_SEARCH_API_KEY`, `TAVILY_API_KEY`, `GOOGLE_API_KEY` (PageSpeed), `GSC_SERVICE_ACCOUNT_JSON` / `GSC_SITE_URL` (Search Console), `PERPLEXITY_API_KEY`, `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET`, connector keys (WordPress, LinkedIn, Resend), `META_AD_ACCOUNT_ID` / `META_ADS_ACCESS_TOKEN` / `META_ADS_SAMPLE_DATA` / `META_GRAPH_API_VERSION`, `NOTIFY_WEBHOOK_URL`, `INGEST_TOKEN`. See [`docs/intelligence-bot.md`](docs/intelligence-bot.md) for the search variables.

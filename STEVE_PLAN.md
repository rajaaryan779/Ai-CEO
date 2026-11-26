# Plan: Build our own "Steve" (an AI CEO that runs a business)

Inspired by Skyfall AI's "Steve" (https://x.com/spisallyouneed/status/2119829366758604963). Their results are self-reported and unverified; this plan targets an intern-scale build of about 4-6 weeks. The aim is a convincing working prototype, not a copy of their product.

## 1. Goal and scope

**One sentence:** give it a business and an objective, and it plans, assigns work to department agents, acts within rules, and shows everything on a live dashboard.

**In scope (MVP)**
- An orchestrator ("CEO") agent
- 4 department agents: Growth/Marketing, Support, Engineering, Sales
- A policy engine (rules and approvals)
- A simple world model (business state and KPIs)
- A live dashboard (the "steveboard")
- A basic feedback loop that improves plans over time

**Out of scope for now**
- Acquiring real businesses
- Fully unsupervised actions with real money
- True recursive self-improvement (research-grade)

**Open decision:** run on a **simulated business** or a **real small project**. Recommendation: simulated (fake SaaS or e-commerce store with seeded data), then connect one real tool later.

## 2. Architecture

### 2.1 High-level diagram

```
Objective (human)
      |
      v
 +--------------+   reads/writes   +---------------+
 | CEO / Planner|<---------------->| World Model   | (KPIs, state, history)
 +------+-------+                  +---------------+
        | tasks
        v
 +--------------+  every action    +---------------+
 | Task Queue   |----------------> | Policy Engine | -> block / allow / ask human
 +------+-------+                  +---------------+
        v
 Department agents (Growth, Support, Eng, Sales) --> Tools (email, CRM, ads, DB...)
        |
        v
 Event log --> Dashboard (live) --> Outcome review --> Learning loop --> CEO
```

### 2.2 Layers and responsibilities

| Layer | Responsibility | Talks to |
|---|---|---|
| **Presentation** | Dashboard (KPIs, live feed, task board, approvals inbox, lessons) | Reads Supabase Realtime; writes approvals and objectives via API routes |
| **API / Control plane** | Next.js route handlers: create objective, approve/reject, trigger planning cycle, health | Presentation, Orchestration, Database |
| **Orchestration** | Durable workflows: planning cycle, task execution, approval wait, evaluation | Agents, Policy engine, Database |
| **Agent runtime** | CEO agent + 4 department agents (LLM calls with typed tools) | AI Gateway (models), Tool layer |
| **Policy engine** | Gatekeeper for every tool call | Policies table, Approvals |
| **Tool layer** | Typed functions: email, CRM, ads, tickets, repo, analytics. Mock first, real later | External services or the simulator |
| **World model** | Business state, KPI history, predictions | Database, Simulator |
| **Learning loop** | Evaluates outcomes, distills lessons, feeds them back | Database, CEO agent |
| **Data** | Postgres (state + append-only event log) and Realtime | Everything above |

### 2.3 Core flows

**Flow A: Objective to plan**
1. A human creates an objective in the dashboard (e.g. "grow MRR 20% in 30 days").
2. The API writes it to `objectives` and starts the `planningCycle` workflow.
3. The workflow loads the latest `kpi_snapshots`, active tasks and top `lessons`.
4. The CEO agent returns a structured plan (JSON schema): tasks, owning agent, priority, predicted KPI impact.
5. Tasks are inserted as `queued`; a `plan_created` event is logged.

**Flow B: Task execution (the hot path)**
1. The scheduler picks a `queued` task and starts a `runTask` workflow.
2. The department agent reasons and chooses a tool call.
3. The policy engine checks the call:
   - **allow**: the tool runs and the result is logged.
   - **deny**: the agent is told why and must choose another action.
   - **require_approval**: the task moves to `needs_approval`, the workflow pauses, and the item appears in the approvals inbox. It resumes when a human approves or rejects.
4. Each step is written to `events`; the dashboard streams them live.
5. The agent ends with a result; the task becomes `done` or `failed`.

**Flow C: Learning loop**
1. A delayed `evaluate` workflow runs after the task's measurement window (e.g. 24h, or one simulated tick).
2. It reads the new KPI values, compares them with the predicted effect, and writes an `outcomes` row with a score.
3. The evaluator agent distills lessons into `lessons` (with confidence and source outcome).
4. The next planning cycle injects the top-N lessons into the CEO and department prompts.

**Flow D: Replan trigger**
A KPI watcher compares new snapshots to expectations. If a metric deviates by more than a threshold (e.g. 15% off forecast), it triggers an immediate `planningCycle`.

### 2.4 Sequence diagram (one task end to end)

```
Human        Dashboard     API       Workflow     CEO      DeptAgent   Policy     Tool      DB
  |--objective-->|--POST--->|--start-->|            |          |          |         |        |
  |              |          |          |--plan----->|          |          |         |        |
  |              |          |          |<--tasks----|          |          |         |        |
  |              |          |          |--insert tasks-------------------------------------->|
  |              |          |          |--runTask------------->|          |         |        |
  |              |          |          |          tool call?   |--check-->|         |        |
  |              |          |          |                       |<-allow---|         |        |
  |              |          |          |                       |--------execute---->|        |
  |              |          |          |                       |<-------result------|        |
  |              |          |          |--log events (every step)-------------------------->|
  |              |<---------Realtime stream of events-------------------------------------- |
  |   (if require_approval: workflow pauses, human clicks approve, workflow resumes)         |
```

### 2.5 Agent design

- **Structure:** each agent = system prompt + allowed tool list + output schema + budget (max steps, max tokens).
- **CEO:** no external tools; it can read KPIs, read lessons, create tasks. It only plans and never acts.
- **Department agents:** act only through their own tools, and only via the policy engine.
- **Prompt assembly per call:** role prompt + objective + current KPIs + relevant lessons + task + tool descriptions.
- **Structured output:** plans, predictions and evaluations use JSON schemas validated with Zod. Invalid output is retried once, then the task fails and is logged.
- **No hidden state:** agents are stateless between calls; everything they need comes from the database, so any step can be resumed or replayed.

### 2.6 Policy engine design

```
check(agent, tool, params, context) ->
  1. Hard denies (never allowed): data deletion, spend over the global cap, tools outside the agent's list
  2. Limits: per-day spend, per-day outbound messages, rate limits (counted from events)
  3. Approval rules: spend > threshold, first use of a new external recipient, anything marked "external"
  4. Default: allow for internal/mock tools, require_approval for real external tools (MVP)
  -> { decision: allow | deny | require_approval, reason }
```

- Rules live in the `policies` table, so they can be edited without a deploy.
- Every decision (including allows) is logged to `events` for audit.
- Deny reasons are returned to the agent, so it can adapt instead of looping.

### 2.7 World model and simulator

- **State:** current KPIs, active experiments, recent actions, per-channel baselines, all derived from `kpi_snapshots` and `events`.
- **Prediction contract:** before a task starts, the CEO stores `{metric, expected_delta, window, confidence}`.
- **Simulator (MVP):** a small deterministic function that, on each "tick", moves KPIs based on actions taken (e.g. an email campaign nudges signups, a support backlog hurts churn) plus noise. This lets the full loop run in minutes in a demo instead of waiting days.
- **Upgrade path:** replace the hand-written simulator with a learned or richer model, and let the CEO run what-if simulations before choosing a plan.

### 2.8 Reliability and safety

- **Durable workflows:** each step is checkpointed, so a crash or deploy never loses a task.
- **Idempotent tools:** every tool call carries an idempotency key to prevent double sends on retries.
- **Budgets:** per-task step and token limits, per-run cost cap, global daily cap, plus a kill switch in the dashboard that pauses all workflows.
- **Truthfulness:** outcomes come only from tool results and measured KPIs, never from an agent's own claim of success.
- **Audit:** the append-only `events` table is the single source of truth for what happened and why.

### 2.9 Security and access

- Supabase Auth for dashboard login; row-level security so users see only their own businesses.
- Service-role key and model keys live in server environment variables only, never in the browser.
- Tool credentials stored per business, scoped to the minimum permissions.
- The approvals endpoint verifies the approver's identity and logs who approved what.
- Prompt-injection defence: content from tools (emails, tickets, web pages) is treated as data, never as instructions, and is passed to agents in clearly delimited blocks.

### 2.10 Observability

- Every LLM call logs model, tokens, latency and cost into `events`.
- Dashboard cost widget (spend per agent, per day).
- Failed tasks surface with their full event trace for debugging.

### 2.11 Repository layout

```
/app                  Next.js pages and API routes (dashboard, approvals, triggers)
/lib/agents           ceo.ts, growth.ts, support.ts, engineering.ts, sales.ts, evaluator.ts
/lib/tools            typed tool functions (mock + real), one file per integration
/lib/policy           check.ts, rules loader
/lib/world            state.ts, predictions.ts, simulator.ts
/lib/workflows        planningCycle, runTask, evaluate
/lib/db               Supabase client, typed queries, schema types
/supabase/migrations  SQL schema and seed data
/docs                 this plan and the demo script
```

## 3. Tech stack

| Layer | Choice | Why |
|---|---|---|
| App and dashboard | Next.js (App Router) + shadcn/ui | Fast to build, easy to deploy |
| Agents | Vercel AI SDK, models via AI Gateway | Tool-calling, structured output, multi-agent |
| Durable execution | Vercel Workflow | Long-running tasks, crash-safe, can pause for approval |
| Database and realtime | Supabase (Postgres + Realtime) | Event log, state and dashboard streaming in one place |
| Models | Claude Sonnet for agents, a cheaper model for routine tasks | Cost control |

## 4. Data model (Postgres)

- `businesses`: id, name, type, goal, status
- `objectives`: business_id, text, target_metric, target_value, deadline
- `kpi_snapshots`: business_id, metric, value, ts (the world model's memory)
- `tasks`: id, objective_id, agent, description, status (queued / running / needs_approval / done / failed), result, parent_task_id
- `events`: append-only log of every agent thought, tool call and result (dashboard reads this)
- `policies`: rule, scope, action (allow / deny / require_approval), limits such as spend per day
- `outcomes`: task_id, expected_effect, actual_effect, score (feeds the learning loop)
- `lessons`: text, agent, confidence, source_outcome_id

## 5. Components

### 5.1 CEO / Planner agent
- Input: objective plus latest KPIs and lessons.
- Output: a structured plan (JSON schema) of tasks, each with an owning agent, expected impact and priority.
- Replans on a schedule (daily) and whenever a KPI moves unexpectedly.

### 5.2 Department agents
Each has its own system prompt and a limited toolset:
- **Growth:** drafts campaigns and posts, proposes experiments, writes SEO content.
- **Support:** reads tickets, drafts replies, escalates edge cases.
- **Engineering:** triages bugs and drafts changes (suggestions only in MVP).
- **Sales:** scores leads, drafts outreach, tracks the pipeline.

Tools are plain typed functions. Start with mock tools that write to the database, then swap in real ones (email, CRM).

### 5.3 Policy engine
- Every tool call passes through `check(action, params)`.
- Result: allow, deny, or require_approval (human approves in the dashboard).
- Example rules: spend over $50 needs approval; no outbound email to more than 20 people per day; never delete data.
- This is the answer to "is it safe?" in any demo.

### 5.4 World model (MVP version)
Skyfall's is a full executable simulation. Ours is lightweight:
- A structured business state: KPIs, active experiments, recent actions.
- A simple forecast: before running a task, the CEO writes the predicted KPI impact; afterwards it is compared with reality.
- Later upgrade: a simulator that estimates an action's effect before acting.

### 5.5 Learning loop (MVP version of recursive self-improvement)
1. After each task, an evaluator compares predicted vs actual effect and writes an `outcomes` row.
2. It distills lessons (e.g. "discount emails beat newsletters for this audience").
3. The top lessons are injected into the CEO's and agents' prompts next cycle.

Not self-modifying code, but it shows measurable improvement over time.

### 5.6 Dashboard ("steveboard")
- **Overview:** KPI cards, trend charts, objective progress.
- **Live feed:** streaming agent activity from `events`.
- **Task board:** queued / running / needs approval / done.
- **Approvals inbox:** approve or reject gated actions.
- **Lessons view:** what it has learned.

## 6. Timeline

| Week | Deliverable | Done when |
|---|---|---|
| 1 | Repo, Supabase schema, auth, seeded fake business, event log, empty dashboard shell | Seeded KPIs visible on the dashboard |
| 2 | CEO agent produces structured plans, task queue, one department agent (Growth) with mock tools | An objective turns into tasks that execute and log |
| 3 | Other 3 agents, policy engine, approvals flow | A risky action pauses for approval |
| 4 | Live dashboard, realtime feed, KPI simulation loop (fake KPIs react to actions) | A full demo runs without manual steps |
| 5 | Prediction vs outcome, lessons, lessons injected into prompts | A second run is visibly better than the first |
| 6 | Hardening, cost caps, one real integration, demo script, README | Clean 5-minute demo and written summary |

## 7. Risks and mitigations

- **Runaway cost:** per-run token budgets and a global daily cap.
- **Harmful actions:** all real actions go through the policy engine; start with approval required for everything external.
- **Hallucinated results:** agents may only report outcomes from tool results, never from their own claims.
- **Scope creep:** keep the world model and self-improvement deliberately simple until the rest works.
- **Unverifiable claims:** do not repeat Skyfall's numbers in our pitch; show our own measured KPIs.

## 8. First three steps

1. Confirm with Anuraag whether he wants the full system or mainly the dashboard and orchestration.
2. Pick the simulated business (suggest a small SaaS) and its 5 key KPIs.
3. Scaffold the Next.js app, create the Supabase schema above, and build the event log and a read-only dashboard.

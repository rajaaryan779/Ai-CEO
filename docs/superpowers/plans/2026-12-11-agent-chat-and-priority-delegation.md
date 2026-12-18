# Per-Agent Chat & Priority-Wise Task Delegation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` or `superpowers:subagent-driven-development` to implement task-by-task. Keep every change minimal, unified, and free of duplicated chat/delegation logic (Karpathy principle: one shared `AgentChatPanel` and one unified `/api/agents/[agentKey]/chat` handler for CEO, Marketing Head, and individual bots).

**Goal:** Give every agent (**AI CEO**, **Marketing Head**, and **all 6 individual Marketing bots**) a persistent 1-on-1 chat interface with built-in **priority-wise task delegation** (`critical | high | medium | low`), matching Paperclip's `ISSUE_PRIORITIES` and `issueRunPriorityRank` execution ordering.

**Architecture:** One `agent_messages` table + `tasks.priority` & `tasks.bot_id` columns in Postgres, one shared `AgentChatPanel` client component, and one parameterized `/api/agents/[agentKey]/chat` endpoint (`GET` history + `POST` chat or priority-tagged task delegation).

**Tech Stack:** Next.js 16.4 App Router, TypeScript, Zod, Supabase Postgres + Realtime, Vercel `workflow`.

---

## Research Summary: Paperclip vs. Ai-CEO

| Area | Paperclip (`ultron`) | Ai-CEO Current State |
|---|---|---|
| Priority levels | `ISSUE_PRIORITIES = ["critical", "high", "medium", "low"]` (`packages/shared/src/constants.ts:213`) | `PlanSchema` has `low \| medium \| high`, but `planForObjective` drops it; `tasks` table has no `priority` column |
| Priority queue order | `issueRunPriorityRank()` in `server/src/services/heartbeat.ts:12821` sorts queued runs by priority before `createdAt` | `runObjectiveWorkflow` loops `taskIds` in insertion order |
| Sub-agent targeting | `assigneeAgentId` on `issues` | `tasks.agent` is department-level (`"marketing"`) only; no `bot_id` column |
| Agent chat & delegation | Issue comments + wakeup requests | No `agent_messages` table, no chat API, no chat UI on `/agents/[id]` or `/departments/marketing/agents/[botId]` |

---

### Task 1: Database Migration (`agent_messages` + `tasks.priority` & `tasks.bot_id`)

**Files:**
- Create: `supabase/migrations/20261211000000_agent_chat_and_task_priority.sql`

- [ ] **Step 1:** Add `priority text not null default 'medium' check (priority in ('critical', 'high', 'medium', 'low'))`, `bot_id text`, and `delegated_by text` to `public.tasks`, plus index `(status, priority, created_at)`.
- [ ] **Step 2:** Create `public.agent_messages` (`id`, `business_id`, `agent_key text not null`, `role text not null check (role in ('user', 'assistant', 'system'))`, `content text not null`, `task_id uuid references tasks(id) on delete set null`, `priority text`, `metadata jsonb not null default '{}'::jsonb`, `created_at timestamptz not null default now()`) with index `(business_id, agent_key, created_at)` and add to `supabase_realtime`.

---

### Task 2: Priority Ranking & Sub-Agent Routing (`lib/agents/priority.ts`, `ceo.ts`, `workflows/task-run.ts`, `department.ts`)

**Files:**
- Create: `lib/agents/priority.ts`
- Create: `lib/agents/priority.check.mjs`
- Modify: `lib/agents/schemas.ts`
- Modify: `lib/agents/ceo.ts`
- Modify: `workflows/task-run.ts`
- Modify: `lib/agents/department.ts`

- [ ] **Step 1:** Create `lib/agents/priority.ts` with `TASK_PRIORITIES = ["critical", "high", "medium", "low"] as const`, `priorityRank(p)` (mirroring Paperclip's `issueRunPriorityRank`), and `sortTasksByPriority(tasks)`.
- [ ] **Step 2:** Write `lib/agents/priority.check.mjs` verifying `critical < high < medium < low` ordering and stable `created_at` tie-breaking.
- [ ] **Step 3:** Update `PlanSchema` (`lib/agents/schemas.ts`) to include `"critical"` and persist `priority` in `planForObjective` (`lib/agents/ceo.ts`).
- [ ] **Step 4:** Sort tasks by `priorityRank` in `runObjectiveWorkflow` (`workflows/task-run.ts`) and honor `task.bot_id` in `runDeptTask` (`lib/agents/department.ts`).
- [ ] **Step 5:** Run `node lib/agents/priority.check.mjs` and `npx tsc --noEmit`.

---

### Task 3: Unified Agent Chat & Delegation API (`/api/agents/[agentKey]/chat`)

**Files:**
- Create: `lib/agents/chat.ts`
- Create: `app/api/agents/[agentKey]/chat/route.ts`

- [ ] **Step 1:** Implement `resolveAgentContext(businessId, agentKey)` in `lib/agents/chat.ts` supporting:
  - `"ceo"` (AI CEO — can answer strategy questions or delegate an objective/plan with priority),
  - `"marketing"` (Marketing Head — can answer department questions or delegate a task to any marketing bot with priority),
  - `"marketing:<botId>"` (all 6 individual Marketing bots — loads that bot's role, `system_prompt_override`, tools, and recent tasks).
- [ ] **Step 2:** Implement `GET` and `POST` in `app/api/agents/[agentKey]/chat/route.ts`:
  - `mode: "chat"` -> stores user message, calls `generateText` with recent conversation + agent context, stores assistant reply.
  - `mode: "delegate"` -> stores user delegation message, creates a priority-tagged `tasks` row (or `objectives` + `planForObjective` for `ceo`), optionally triggers `runSingleTaskWorkflow` / `runObjectiveWorkflow`, and stores an assistant confirmation message linked to `task_id`.
- [ ] **Step 3:** Verify `npx tsc --noEmit`.

---

### Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots

**Files:**
- Create: `components/agent-chat-panel.tsx`
- Modify: `app/agents/[id]/page.tsx`
- Modify: `components/marketing/agent-detail-page.tsx`

- [ ] **Step 1:** Build `components/agent-chat-panel.tsx` with:
  - Message thread (user / assistant / linked task status pill + priority badge).
  - Mode toggle: **Chat** vs **Delegate Task**.
  - **Priority selector** (`Critical`, `High`, `Medium`, `Low`) when delegating (with Paperclip-style color badges).
  - Optional **Target Bot** selector when chatting with **Marketing Head (`marketing`)**.
- [ ] **Step 2:** Mount `AgentChatPanel` in `app/agents/[id]/page.tsx` (for `ceo`, `marketing`, and other roster agents) and in the right sidebar of `components/marketing/agent-detail-page.tsx` (for each individual Marketing bot).
- [ ] **Step 3:** Run `npx tsc --noEmit`, verify locally, and commit.

# Standalone Marketing Department Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone, full-screen Marketing Department Workspace at `/departments/marketing` (opened in a new tab from the Overview `OrgMap`) with a 2D/isometric live Office Room, interactive Employees & Hierarchy tree, `@ilamy/calendar` Planner & Scheduler, production Department Settings, Bot Agent Settings drawer, and automated collaboration & feedback loop.

**Architecture:** `app/departments/marketing/page.tsx` renders a full-screen workspace (`data-standalone`) that suppresses the global `SiteHeader` sidebar offset via `globals.css` and loads real state from Supabase (`getMarketingWorkspaceData`) with `RealtimeRefresher`. The UI uses a Paperclip-inspired 5-tab `PageTabBar` (`office`, `hierarchy`, `planner`, `settings`, `loop`) backed by PostgreSQL tables (`marketing_department_settings`, `marketing_bot_configs`, `marketing_handoffs`) and Next.js Route Handlers (`/api/marketing/*`), while preserving `Ai-CEO`'s `REGISTRY`, `checkPolicy()` Publish Gate, and deterministic KPI rules.

**Tech Stack:** Next.js 16.4 (App Router), React 19, TypeScript, Tailwind CSS v4 (Ember dark theme), `shadcn` / `@base-ui/react`, `lucide-react`, `motion`, `@ilamy/calendar`, Supabase Postgres + Realtime, Vercel `workflow`.

**Spec:** [`docs/marketing-growth/00-marketing-agent-summary.md`](file:///f:/Ai-CEO/docs/marketing-growth/00-marketing-agent-summary.md) and [`docs/departments/marketing.md`](file:///f:/Ai-CEO/docs/departments/marketing.md), plus Paperclip tab/org patterns from `AgentDetail.tsx` and `OrgChart.tsx`.

## Global Constraints

- **Ember theme & business-agnostic UI:** Use `#09090b` ground, `#dc2626` primary crimson, `#f59e0b` amber for founder attention (`DESIGN.md`), and never hardcode OyeLabs-specific copy in components.
- **Numbers come from code, not the model:** All task counts, spend totals, claims counts, and KPIs are computed deterministically in TypeScript/SQL.
- **Draft -> Policy Gate -> Human Approval -> Publish:** No tool or UI action may bypass `content_items` + `checkPolicy()` for `public: true` actions.
- **Standalone full-screen route:** `/departments/marketing` must render without the global left sidebar (`lg:pl-60` removed when `[data-standalone]` is present) and without breaking sidebar layout on all other routes.
- **Verification:** Every library module has a colocated `*.check.mjs` test script; all changes must pass `node lib/marketing/*.check.mjs`, `npm run lint`, and `npm run build`.

## Review Focus

1. **Sidebar padding bleed on standalone route:** If `app/layout.tsx` keeps `lg:pl-60` on `<body>`, `/departments/marketing` will have a 240px blank left gutter unless `body:has([data-standalone]) { padding-left: 0; }` is enforced and verified.
2. **Missing DB rows for new businesses:** A newly seeded or existing business will have zero rows in `marketing_department_settings` and `marketing_bot_configs`; `getMarketingWorkspaceData()` must merge deterministic code defaults so the UI never crashes on `null`.
3. **Bot tool permission drift:** Disabling a bot or blocking a tool in `marketing_bot_configs` must be reflected in the UI AND respected when routing/executing tasks, without allowing a bot to enable a `public: true` tool to auto-publish without `checkPolicy()`.
4. **Calendar reschedule on invalid/missing `scheduled_for`:** Dragging or rescheduling a `content_items` row with `status = 'published'` or an invalid ISO timestamp must be rejected with `400` by `PATCH /api/marketing/schedule`.
5. **Overview `OrgMap` link compatibility:** Changing `marketing` on `OrgMap` to `/departments/marketing` (with `target="_blank"`) must leave `sales` (`/agents/sales`) and all executive nodes (`/agents/ceo`, `/agents/cfo`, etc.) intact.

---

### Task 1: Database Migration for Marketing Workspace Tables

**Files:**
- Create: `supabase/migrations/20261207010000_marketing_workspace.sql`

**Interfaces:**
- Produces tables: `marketing_department_settings`, `marketing_bot_configs`, `marketing_handoffs`, plus idempotent scheduling columns on `content_items` (`scheduled_for`, `utm_params`, `depends_on_id`).

- [ ] **Step 1: Write the migration file `supabase/migrations/20261207010000_marketing_workspace.sql`**

Define:
1. `marketing_department_settings` (`business_id uuid primary key references businesses(id) on delete cascade`, `auto_route boolean not null default true`, `auto_handoff boolean not null default true`, `require_claims_grounding boolean not null default true`, `auto_feedback_loop boolean not null default true`, `auto_pause_fatigued_ads boolean not null default true`, `sandbox_mode boolean not null default true`, `daily_llm_cap_usd numeric(10,2) not null default 5.00`, `ad_spend_cap_usd numeric(10,2) not null default 0.00`, `channel_caps jsonb not null default '{"blog_per_week":3,"linkedin_per_day":2,"x_per_day":2,"instagram_per_day":2,"newsletter_per_week":1,"min_gap_hours":4}'::jsonb`, `cms_config jsonb not null default '{}'::jsonb`, `ga4_property_id text`, `gsc_site_url text`, `never_say text[] not null default '{}'`, `updated_at timestamptz not null default now()`).
2. `marketing_bot_configs` (`id uuid primary key default gen_random_uuid()`, `business_id uuid not null references businesses(id) on delete cascade`, `bot_id text not null`, `display_name text not null`, `role_summary text not null`, `enabled boolean not null default true`, `model_tier text not null default 'sonnet' check (model_tier in ('haiku','sonnet','opus'))`, `daily_cap_usd numeric(10,2) not null default 2.00`, `system_prompt text not null default ''`, `tool_permissions jsonb not null default '{}'::jsonb`, `handoff_targets text[] not null default '{}'`, `updated_at timestamptz not null default now()`, `unique (business_id, bot_id)`).
3. `marketing_handoffs` (`id uuid primary key default gen_random_uuid()`, `business_id uuid not null references businesses(id) on delete cascade`, `task_id uuid references tasks(id) on delete set null`, `from_bot text not null`, `to_bot text not null`, `artifact_type text not null`, `artifact_id text`, `summary text`, `status text not null default 'completed' check (status in ('queued','completed','blocked'))`, `created_at timestamptz not null default now()`).
4. Idempotent `alter table content_items add column if not exists scheduled_for timestamptz`, `utm_params jsonb`, `depends_on_id uuid`.

- [ ] **Step 2: Apply and verify migration locally**

Run: `npx supabase db reset`
Expected: Migration `20261207010000_marketing_workspace.sql` applies cleanly with exit code 0.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261207010000_marketing_workspace.sql
git commit -m "db: add marketing_department_settings, marketing_bot_configs, and marketing_handoffs"
```

---

### Task 2: Canonical Marketing Bots & Workspace Data Loader (`lib/marketing/bots.ts` & `lib/marketing/workspace.ts`)

**Files:**
- Create: `lib/marketing/bots.ts`
- Create: `lib/marketing/workspace.ts`
- Test: `lib/marketing/bots.check.mjs`

**Interfaces:**
- Produces `MARKETING_BOTS: readonly MarketingBotDef[]`, `botForTool(toolName: string): MarketingBotId`, `mergeBotConfig(def, row)`, `DEFAULT_DEPARTMENT_SETTINGS`, `mergeDepartmentSettings(row)` in `lib/marketing/bots.ts`.
- Produces `getMarketingWorkspaceData(businessId: string): Promise<MarketingWorkspaceData>` in `lib/marketing/workspace.ts`.

- [ ] **Step 1: Write the failing test `lib/marketing/bots.check.mjs`**

```js
import assert from "node:assert/strict";
import { MARKETING_BOTS, botForTool, mergeBotConfig, mergeDepartmentSettings } from "./bots.ts";

assert.equal(MARKETING_BOTS.length, 6);
assert.equal(botForTool("draft_seo_article"), "seo");
assert.equal(botForTool("ingest_product_surface"), "intel");
assert.equal(botForTool("publish_social_post"), "publisher");
assert.equal(botForTool("unknown_tool"), "intel");

const mergedBot = mergeBotConfig(MARKETING_BOTS[0], null);
assert.equal(mergedBot.enabled, true);
assert.equal(mergedBot.model_tier, "sonnet");

const mergedSettings = mergeDepartmentSettings(null);
assert.equal(mergedSettings.sandbox_mode, true);
assert.equal(mergedSettings.channel_caps.linkedin_per_day, 2);
console.log("bots.check.mjs passed");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types lib/marketing/bots.check.mjs`
Expected: FAIL with module not found `lib/marketing/bots.ts`.

- [ ] **Step 3: Implement `lib/marketing/bots.ts` and `lib/marketing/workspace.ts`**

- In `lib/marketing/bots.ts`: define `MarketingBotId` (`"intel" | "seo" | "creative" | "scheduler" | "publisher" | "analytics"`), `MARKETING_BOTS` (matching the 6 specialized bots, their desk labels, animation modes `"researching" | "typing" | "designing" | "scheduling" | "publishing" | "analyzing"`, tools, inputs, outputs, and default `handoff_targets`), `botForTool()`, `mergeBotConfig()`, `DEFAULT_DEPARTMENT_SETTINGS`, and `mergeDepartmentSettings()`.
- In `lib/marketing/workspace.ts`: implement `getMarketingWorkspaceData(businessId)` querying `businesses`, `tasks` (`agent = 'marketing'`), `events` (`agent = 'marketing'`), `lessons`, `reports`, `claims_library`, `market_gaps`, `content_items`, `mcp_servers`, `marketing_department_settings`, `marketing_bot_configs`, `marketing_handoffs`, and `teamFor(businessId)` in parallel; compute per-bot live status (`working | awaiting | queued | idle`) and task counts deterministically.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types lib/marketing/bots.check.mjs`
Expected: PASS (`bots.check.mjs passed`).

- [ ] **Step 5: Commit**

```bash
git add lib/marketing/bots.ts lib/marketing/workspace.ts lib/marketing/bots.check.mjs
git commit -m "feat(marketing): add canonical bot definitions and workspace data loader"
```

---

### Task 3: Marketing Workspace API Routes (`/api/marketing/*`)

**Files:**
- Create: `app/api/marketing/settings/route.ts`
- Create: `app/api/marketing/bots/[botId]/route.ts`
- Create: `app/api/marketing/claims/route.ts`
- Create: `app/api/marketing/schedule/route.ts`
- Create: `app/api/marketing/dispatch/route.ts`
- Test: `lib/marketing/workspace-api.check.mjs`

**Interfaces:**
- Consumes: `MARKETING_BOTS`, `mergeDepartmentSettings` from `lib/marketing/bots.ts`, `planForObjective` from `lib/agents/ceo.ts`.
- Produces: Zod-validated `GET/PATCH /api/marketing/settings`, `PATCH /api/marketing/bots/[botId]`, `POST/PATCH /api/marketing/claims`, `PATCH /api/marketing/schedule`, `POST /api/marketing/dispatch`.

- [ ] **Step 1: Write the failing validation test `lib/marketing/workspace-api.check.mjs`**

Test Zod schemas for settings update, bot config update (rejecting invalid `model_tier` or negative `daily_cap_usd`), schedule update (rejecting non-ISO `scheduled_for`), and dispatch payload (requiring non-empty `goal`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types lib/marketing/workspace-api.check.mjs`
Expected: FAIL with missing schema exports.

- [ ] **Step 3: Implement Zod schemas in `lib/marketing/schemas.ts` and the 5 route handlers**

- `lib/marketing/schemas.ts`: export `DepartmentSettingsPatchSchema`, `BotConfigPatchSchema`, `ClaimCreateSchema`, `SchedulePatchSchema`, `DispatchGoalSchema`.
- `app/api/marketing/settings/route.ts`: `GET` returns merged settings for primary business; `PATCH` upserts `marketing_department_settings`.
- `app/api/marketing/bots/[botId]/route.ts`: validates `botId` against `MARKETING_BOTS`, upserts `marketing_bot_configs`.
- `app/api/marketing/claims/route.ts`: `POST` inserts into `claims_library`; `PATCH` updates `status` (`active` | `retired`).
- `app/api/marketing/schedule/route.ts`: verifies `content_items` row is not `published`, updates `scheduled_for` and `channel`.
- `app/api/marketing/dispatch/route.ts`: inserts an `objectives` row and triggers `runObjectiveWorkflow` (from `workflows/task-run.ts`) or `planForObjective`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types lib/marketing/workspace-api.check.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/marketing/schemas.ts app/api/marketing/settings/route.ts app/api/marketing/bots/[botId]/route.ts app/api/marketing/claims/route.ts app/api/marketing/schedule/route.ts app/api/marketing/dispatch/route.ts lib/marketing/workspace-api.check.mjs
git commit -m "feat(marketing): add workspace API routes for settings, bots, claims, schedule, and dispatch"
```

---

### Task 4: Standalone Route Shell, CSS Isolation & Overview `OrgMap` Routing

**Files:**
- Modify: `app/globals.css` (add `body:has([data-standalone]) { padding-left: 0 !important; }`)
- Modify: `components/org-map.tsx:154-176` (route `marketing` node to `/departments/marketing`)
- Create: `app/departments/marketing/page.tsx`
- Create: `components/marketing/department-header.tsx`
- Create: `components/marketing/workspace-shell.tsx`

**Interfaces:**
- Consumes: `getMarketingWorkspaceData` from `lib/marketing/workspace.ts`.
- Produces: `/departments/marketing` server page + `WorkspaceShell` client component with Paperclip-style 5-tab navigation (`office`, `hierarchy`, `planner`, `settings`, `loop`) synced to `?tab=` search param.

- [ ] **Step 1: Add standalone CSS rule to `app/globals.css`**

Append `body:has([data-standalone]) { padding-left: 0 !important; }` so `/departments/marketing` renders full-width without the 240px sidebar gutter.

- [ ] **Step 2: Update `components/org-map.tsx` to link Marketing to `/departments/marketing`**

In `components/org-map.tsx` line 157, change `href={`/agents/${n.id}`}` to `href={n.id === "marketing" ? "/departments/marketing" : `/agents/${n.id}`}` (keeping `newTab={!n.executive}` so Marketing opens in a standalone full-screen tab).

- [ ] **Step 3: Create `components/marketing/department-header.tsx` and `components/marketing/workspace-shell.tsx`**

- `DepartmentHeader`: Back link (`/`), Marketing icon, title + live status pill, supervisor name, KPI summary strip (`Tasks done`, `Awaiting approval`, `Model spend`, `Claims`), `Run weekly review` button, `New Marketing Goal` modal trigger (calls `POST /api/marketing/dispatch`), and `ThemeToggle`.
- `WorkspaceShell`: Renders `DepartmentHeader` + 5-tab bar (`Office Room`, `Employees & Hierarchy`, `Planner & Scheduler`, `Department Settings`, `Collab & Feedback Loop`) + renders the active tab component and the shared `BotSettingsDrawer` whenever `selectedBotId` is set.

- [ ] **Step 4: Create `app/departments/marketing/page.tsx`**

Server Component (`export const dynamic = "force-dynamic"`) wrapping `<div data-standalone className="flex min-h-screen flex-col">` with `<RealtimeRefresher />` and `<WorkspaceShell data={data} />`.

- [ ] **Step 5: Verify build & lint**

Run: `npm run lint && npm run build`
Expected: 0 errors; `/departments/marketing` builds cleanly.

- [ ] **Step 6: Commit**

```bash
git add app/globals.css components/org-map.tsx components/marketing/department-header.tsx components/marketing/workspace-shell.tsx app/departments/marketing/page.tsx
git commit -m "feat(marketing): add standalone /departments/marketing shell and OrgMap link"
```

---

### Task 5: Tab 1 — Live 2D/Isometric Office Room & Bot Agent Settings Drawer

**Files:**
- Create: `components/marketing/office-room.tsx`
- Create: `components/marketing/bot-settings-drawer.tsx`

**Interfaces:**
- Consumes: `MarketingBotState[]`, `handoffs`, `pendingApprovals` from `MarketingWorkspaceData`.
- Produces: Visual 2D/isometric office floorplan with 6 animated workstations + Marketing Lead podium + Policy Gate desk; clicking any bot opens `BotSettingsDrawer` which saves via `PATCH /api/marketing/bots/[botId]`.

- [ ] **Step 1: Build `components/marketing/office-room.tsx`**

Render an isometric/2D office grid (`aspect-[16/9]` responsive canvas in Ember dark palette):
- **Zones:** CEO Objective Inbox (top), Marketing Lead Podium (center), Policy & Claims Gate Checkpoint (bottom-center), and 6 themed bot desks (`Intelligence Desk`, `SEO/GEO Lab`, `Creative Studio`, `Planner Hub`, `Publish Terminal`, `Ads & Analytics Command`).
- **Live animations (`motion` + CSS keyframes):** Each desk renders a bot avatar at a monitor/desk with state-driven animation (`researching` radar pulse, `typing` screen lines, `designing` palette glow, `scheduling` clock tick, `publishing` signal wave, `analyzing` bar chart, `awaiting` amber ring, `idle` subtle breathing).
- **Status badge & click handler:** Each bot shows its live status badge (`working`, `awaiting`, `queued`, `idle`) and active task snippet; clicking any bot desk calls `onSelectBot(bot.id)` to open `BotSettingsDrawer`.

- [ ] **Step 2: Build `components/marketing/bot-settings-drawer.tsx`**

Slide-over drawer (Sheet/Dialog from `@base-ui/react`) with full **Bot Agent Settings**:
- Header: Bot icon, color, name, status badge, `Enabled` toggle switch.
- Form fields: `Display Name`, `Role Summary`, `Model Tier` (`haiku` | `sonnet` | `opus`), `Daily LLM Spend Cap ($)`, `System Prompt Override`.
- Tool Permissions list: Every tool assigned to this bot from `REGISTRY.marketing.tools` with `Allowed` / `Require Approval` / `Blocked` selector (enforcing that `public: true` tools cannot be set to bypass `checkPolicy()`).
- Handoff Targets: Multi-select checkboxes for downstream bots.
- Footer: `Save Bot Settings` button calling `PATCH /api/marketing/bots/[botId]` + `router.refresh()`.

- [ ] **Step 3: Wire `OfficeRoom` and `BotSettingsDrawer` into `WorkspaceShell`**

Update `components/marketing/workspace-shell.tsx` to render `<OfficeRoom />` in the `office` tab and `<BotSettingsDrawer />` when a bot is selected.

- [ ] **Step 4: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/marketing/office-room.tsx components/marketing/bot-settings-drawer.tsx components/marketing/workspace-shell.tsx
git commit -m "feat(marketing): add animated 2D/isometric Office Room and Bot Agent Settings drawer"
```

---

### Task 6: Tab 2 — Interactive Employees & Hierarchy Org Tree

**Files:**
- Create: `components/marketing/org-hierarchy.tsx`

**Interfaces:**
- Consumes: `supervisor`, `bots`, `tasks`, `onSelectBot`.
- Produces: Interactive department org chart (`Human Supervisor` & `AI CEO` -> `Marketing Lead` -> `6 Specialized Bots`) with zoom/reset controls, live task count badges (`running`, `queued`, `done`, `awaiting`), and click-to-configure opening `BotSettingsDrawer`.

- [ ] **Step 1: Build `components/marketing/org-hierarchy.tsx`**

Implement a clean SVG-connector + card hierarchy tree (inspired by Paperclip's `OrgChart.tsx`):
- Tier 1: Human Supervisor card (links to `/team`) + AI CEO card (links to `/agents/ceo`).
- Tier 2: Marketing Lead orchestrator card (shows total department queued/running/awaiting counts).
- Tier 3: 6 Specialized Bot cards arranged in a balanced row/grid with curved SVG hierarchy lines, status dot, active/queued/done counters, model tier badge, and `Configure Bot` click action (`onSelectBot(bot.id)`).

- [ ] **Step 2: Wire `OrgHierarchy` into `WorkspaceShell`**

Render `<OrgHierarchy />` in the `hierarchy` tab of `components/marketing/workspace-shell.tsx`.

- [ ] **Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add components/marketing/org-hierarchy.tsx components/marketing/workspace-shell.tsx
git commit -m "feat(marketing): add interactive Employees & Hierarchy org tree"
```

---

### Task 7: Tab 3 — Planner & Scheduler (`@ilamy/calendar` + Channel Lanes + Durable Queue)

**Files:**
- Modify: `package.json` (install `@ilamy/calendar`)
- Create: `components/marketing/planner-scheduler.tsx`

**Interfaces:**
- Consumes: `contentItems`, `settings.channel_caps`.
- Produces: `@ilamy/calendar` interactive week/month view mapped to `content_items.scheduled_for`, channel frequency cap cards, and durable publish queue with reschedule action (`PATCH /api/marketing/schedule`).

- [ ] **Step 1: Install `@ilamy/calendar`**

Run: `npm install @ilamy/calendar`
Expected: Package added to `package.json` and `package-lock.json`.

- [ ] **Step 2: Build `components/marketing/planner-scheduler.tsx`**

- Map `content_items` rows (`scheduled_for ?? created_at`) to `IlamyCalendar` events colored by channel (`article`, `social`, `newsletter`, `ad_creative`) and handle `onEventUpdate` / date-slot reschedule by calling `PATCH /api/marketing/schedule`.
- Render **Channel Lanes & Cadence Caps** strip (`Blog/CMS`, `LinkedIn`, `X`, `Instagram`, `Newsletter`, `Meta Ads`) showing configured daily/weekly caps and current queue counts.
- Render **Durable Queue Table** below with `title`, `kind`, `channel`, `status`, `scheduled_for`, `utm_params` badge, and inline date/time reschedule control.

- [ ] **Step 3: Wire `PlannerScheduler` into `WorkspaceShell`**

Render `<PlannerScheduler />` in the `planner` tab of `components/marketing/workspace-shell.tsx`.

- [ ] **Step 4: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json components/marketing/planner-scheduler.tsx components/marketing/workspace-shell.tsx
git commit -m "feat(marketing): add ilamy-calendar Planner & Scheduler tab"
```

---

### Task 8: Tab 4 — Production Department Settings

**Files:**
- Create: `components/marketing/department-settings.tsx`

**Interfaces:**
- Consumes: `settings`, `claims`, `mcpServers`, `messagingDocs`.
- Produces: Multi-section settings form saving to `PATCH /api/marketing/settings` and `POST/PATCH /api/marketing/claims`.

- [ ] **Step 1: Build `components/marketing/department-settings.tsx`**

Implement 5 production settings sections:
1. **Brand & Messaging House:** Active `messaging` document summary + `never_say` banned phrases tag editor.
2. **Claims Library:** Live list of `claims_library` rows with `Add Claim` form (`claim_text`, `metric_value`, `source_ref`) and `Retire` toggle calling `/api/marketing/claims`.
3. **CMS, Social, Ads & GA4 Connections:** Status + configuration inputs for `ga4_property_id`, `gsc_site_url`, WordPress/Blogspot/Webhook mode, Meta Ads sandbox indicator, and connected MCP servers list (with link to `/connections`).
4. **Spend & Frequency Caps:** `daily_llm_cap_usd`, `ad_spend_cap_usd`, `blog_per_week`, `linkedin_per_day`, `x_per_day`, `instagram_per_day`, `newsletter_per_week`, `min_gap_hours`.
5. **Automation & Feedback Loop Toggles:** `auto_route`, `auto_handoff`, `require_claims_grounding`, `auto_feedback_loop`, `auto_pause_fatigued_ads`, `sandbox_mode`, plus `Save Department Settings` button (`PATCH /api/marketing/settings`).

- [ ] **Step 2: Wire `DepartmentSettings` into `WorkspaceShell`**

Render `<DepartmentSettings />` in the `settings` tab of `components/marketing/workspace-shell.tsx`.

- [ ] **Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add components/marketing/department-settings.tsx components/marketing/workspace-shell.tsx
git commit -m "feat(marketing): add production Marketing Department Settings tab"
```

---

### Task 9: Tab 5 — Automated Collaboration & Feedback Loop

**Files:**
- Create: `components/marketing/collab-loop.tsx`
- Modify: `lib/agents/department.ts` (record `marketing_handoffs` row after marketing tool execution when `auto_handoff` is enabled)

**Interfaces:**
- Consumes: `handoffs`, `events`, `settings`, `botForTool` from `lib/marketing/bots.ts`.
- Produces: Live 5-stage pipeline visualizer (`CEO/Direct Goal -> Auto-Route -> Bot Handoffs -> Policy Gate -> Real Metrics Feedback`), quick goal dispatch card, and chronological handoff & feedback trace.

- [ ] **Step 1: Record `marketing_handoffs` in `lib/agents/department.ts` on marketing tool completion**

After a marketing tool succeeds in `runDeptTask`, determine `fromBot = botForTool(choice.tool)` and look up `handoff_targets[0]` from `marketing_bot_configs` (defaulting to the next bot in the chain), inserting a `marketing_handoffs` row when `auto_handoff` is enabled.

- [ ] **Step 2: Build `components/marketing/collab-loop.tsx`**

Render:
- 5-stage interactive pipeline cards (`1. Goal Trigger`, `2. Lead Auto-Route`, `3. Bot-to-Bot Handoffs`, `4. Policy & Claims Gate`, `5. Real Metrics Feedback`).
- Inline **Trigger Marketing Task** form (`POST /api/marketing/dispatch`) so the founder can test the loop directly from the workspace.
- **Live Handoff & Feedback Trace** table listing recent `marketing_handoffs` and `kpi_ingested` / `outcome_evaluated` events.

- [ ] **Step 3: Wire `CollabLoop` into `WorkspaceShell`**

Render `<CollabLoop />` in the `loop` tab of `components/marketing/workspace-shell.tsx`.

- [ ] **Step 4: Run full verification suite**

Run:
```bash
node --experimental-strip-types lib/marketing/bots.check.mjs
node --experimental-strip-types lib/marketing/workspace-api.check.mjs
node lib/marketing/seo.check.mjs
node lib/policy/rules.check.mjs
npm run lint
npm run build
```
Expected: All check scripts, `lint`, and `build` pass with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add lib/agents/department.ts components/marketing/collab-loop.tsx components/marketing/workspace-shell.tsx
git commit -m "feat(marketing): add automated collaboration and feedback loop tab"
```

---

### Task 10: Paperclip-Style Global, Department & Per-Bot Credit / Spend Cap (`budget_policies` + `budget_incidents`)

**Files:**
- Create: `supabase/migrations/20261207020000_budget_policies.sql`, `lib/policy/budget.check.mjs`
- Modify: `lib/policy/budget.ts`, `app/rules/page.tsx`, `components/marketing/bot-settings-drawer.tsx`, `components/marketing/department-settings.tsx`

**Interfaces:**
- Consumes: `events` (`type = 'llm_call'`), `businesses`, `marketing_bot_configs`.
- Produces:
  - `budget_policies` (`scope_type`: `'company' | 'department' | 'agent'`, `scope_id` e.g. `'*'`, `'ceo'`, `'cfo'`, `'coo'`, `'chief_of_staff'`, `'marketing'`, `'sales'`, `'marketing:intel'`, `window_kind`: `'daily' | 'calendar_month_utc' | 'lifetime'`, `amount_cents`, `warn_percent` default `80`, `hard_stop_enabled` default `true`, `is_active`).
  - `budget_incidents` (`threshold_type`: `'warning' | 'hard_stop'`, `amount_limit_cents`, `amount_observed_cents`, `status`: `'open' | 'resolved' | 'dismissed'`).
  - `spendBlockedReason(businessId, agent, botId?)` checking **ACEO / company-wide cap -> department cap -> individual bot/agent cap** across `daily`, `calendar_month_utc`, and `lifetime` (exact `$5` credit cap) windows, logging `budget_incidents` at `warn_percent` (80%) and hard-stopping at 100%.

- [ ] **Step 1: Write failing check `lib/policy/budget.check.mjs`**
  Assert: assigning a `$5` (`500` cents) `lifetime` credit to `ceo` or `marketing:seo` allows spend at `$4.50` (with 80% warning) and hard-stops at `$5.00` across any department or ACEO.
- [ ] **Step 2: Run `node lib/policy/budget.check.mjs` to verify RED**
- [ ] **Step 3: Write `20261207020000_budget_policies.sql` and update `lib/policy/budget.ts`**
  Compute observed spend in cents from `events` (`llm_call`) for `daily`, `calendar_month_utc`, and `lifetime` windows; enforce hierarchical `company -> department -> agent/bot` caps in `spendBlockedReason()`.
- [ ] **Step 4: Expose Credit Cap controls in `/rules` (ACEO + all departments), `DepartmentSettings`, and `BotSettingsDrawer`**
- [ ] **Step 5: Run `node lib/policy/budget.check.mjs`, `npm run lint`, and `npm run build` to verify GREEN and commit**

# Lively 3D Isometric Office, Separate Agent Settings Window & Real Connectors Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the Marketing Office into a lively 3D isometric pixel-styled office using `three` (MIT), open a dedicated full-page settings window (`/departments/marketing/agents/[botId]`) with complete Paperclip per-agent settings & separate per-agent API keys, and upgrade all Connectors to collect real credentials and test live API connectivity.

**Architecture:**
- **License-clean 3D Isometric Office:** `ajsahni/agents-office` uses PolyForm Noncommercial 1.0.0 (prohibits adapting into another agent product), so we **do not copy** any code or assets from it. Instead, we build an original MIT-clean 3D isometric office using **`three` (`@types/three`)** with `OrthographicCamera`, crisp `NearestFilter` pixel-art canvas textures, animated 3D/voxel bot characters at desks (and walking/lounging when idle), glowing monitors, coffee lounge, bookshelves, server racks, and clickable raycasting that opens `/departments/marketing/agents/[botId]` in a new tab/window.
- **Complete Paperclip Agent Settings Window:** Dedicated standalone route `/departments/marketing/agents/[botId]` implementing every setting from Paperclip's `AgentConfigForm.tsx` (`adapter_type`, `model_tier`, **separate per-agent API key + `env_vars`**, `instructions` markdown editor, `heartbeat` + Advanced Run Policy, `$` credit cap, tool permissions, handoffs, and live runs).
- **Real Credential-Validated Connectors:** `POST /api/marketing/connections/test` validates real credentials against WordPress REST, Meta Graph (`graph.facebook.com`), Blogger API v3, Resend, and Custom Signed Webhooks before marking a connector `connected`.

**Tech Stack:** `three` + `@types/three` (MIT), Next.js 16.4, React 19, TypeScript, Tailwind CSS v4, Supabase (service-role-only secret storage via `getServiceSupabase()`).

**Spec:**
- [`docs/marketing-growth/07-paperclip-office-and-agent-ui.md`](../../marketing-growth/07-paperclip-office-and-agent-ui.md)
- [`docs/marketing-growth/08-paperclip-agent-settings-and-production-architecture.md`](../../marketing-growth/08-paperclip-agent-settings-and-production-architecture.md)

## Global Constraints

- **Strict license hygiene:** Zero code or assets copied from `ajsahni/agents-office` (PolyForm Noncommercial). Use MIT `three` only.
- **Secret isolation:** Per-agent API keys (`bot_secrets` / `api_key`) and connector credentials (`department_connections.config`) are read/written server-side only via `getServiceSupabase()` and **never** returned unmasked to the browser.
- **Real connection verification:** Connectors only show `connected` after passing a live API check (or explicit `dry_run` mode).

## Review Focus

- **Secret leakage to client:** Server components must mask `api_key` / `access_token` / `application_password` (e.g. `sk-ant-...****`) before passing props to Client Components.
- **WebGL context leak on tab switch:** `ThreeOfficeCanvas` must dispose `renderer`, `geometry`, `material`, and `ResizeObserver` on unmount.
- **SSRF on Custom Webhook / WordPress URL test:** `POST /api/marketing/connections/test` must validate URLs with `isPublicHttpsUrl()` before fetching.
- **Invalid botId route:** `/departments/marketing/agents/[botId]` must call `notFound()` for unknown bot IDs.
- **Run policy bounds:** `timeout_sec`, `cooldown_sec`, and `max_concurrent_runs` must be clamped with Zod before saving.

---

### Task 1: Database Migration for Per-Agent Secrets, Full Paperclip Run Policy & Connector Validation

**Files:**
- Create: `supabase/migrations/20261210000000_agent_secrets_and_run_policy.sql`
- Modify: `lib/marketing/schemas.ts`, `lib/marketing/workspace.ts`

- [ ] **Step 1: Write migration extending `marketing_bot_configs` and adding `bot_secrets`**
  Add `title`, `reports_to`, `adapter_type`, `timeout_sec`, `grace_sec`, `wake_on_demand`, `cooldown_sec`, `continue_after_max_turn`, `continuation_attempts`, `continuation_delay_sec`, `env_vars jsonb` to `marketing_bot_configs`, and create `bot_secrets` (`business_id`, `bot_id`, `provider`, `api_key_masked`, `api_key_secret`) for server-only secret storage.
- [ ] **Step 2: Extend `BotConfigPatchSchema` and `getMarketingWorkspaceData()` (masking secrets before returning to UI)**
- [ ] **Step 3: Verify `npx tsc --noEmit`**

---

### Task 2: Separate Agent Settings Window (`/departments/marketing/agents/[botId]`)

**Files:**
- Create: `app/departments/marketing/agents/[botId]/page.tsx`, `components/marketing/agent-detail-page.tsx`, `app/api/marketing/bots/[botId]/secret/route.ts`
- Modify: `components/marketing/office-room.tsx`, `components/marketing/org-hierarchy.tsx` (open `/departments/marketing/agents/[botId]` in a new tab/window on click!)

- [ ] **Step 1: Build `POST /api/marketing/bots/[botId]/secret` to store per-agent API keys securely via `getServiceSupabase()`**
- [ ] **Step 2: Build `components/marketing/agent-detail-page.tsx` with all Paperclip sections**
  - Identity & Reporting (`Name`, `Title`, `Reports to`, `Role Summary`)
  - Adapter, Model & **Separate Per-Agent API Key + Env Vars Editor**
  - Dedicated **Markdown Agent Instructions Editor**
  - **Run Policy & Heartbeat** (`Timeout`, `Grace`, `Heartbeat Interval`, `Wake on demand`, `Cooldown`, `Max concurrent runs`, `Continue after max-turn`, `Continuation attempts/delay`)
  - **Credit & Spend Cap** (`$5` lifetime/daily/monthly) + **Tool Permissions** + **Handoffs** + **Live Runs Log**
- [ ] **Step 3: Create `app/departments/marketing/agents/[botId]/page.tsx` (`data-standalone`) and update Office/Hierarchy click handlers to open in a separate window (`window.open`)**
- [ ] **Step 4: Verify `npx tsc --noEmit` & commit**

---

### Task 3: Lively 3D Isometric Pixel-Styled Marketing Office (`three` MIT)

**Files:**
- Modify: `package.json` (`three`, `@types/three`)
- Create: `components/marketing/three-office.tsx`
- Modify: `components/marketing/office-room.tsx`

- [ ] **Step 1: Install `three` and `@types/three` (MIT)**
- [ ] **Step 2: Build `components/marketing/three-office.tsx`**
  - `OrthographicCamera` isometric 3D scene with pixel-art canvas textures (`NearestFilter`): wood-plank floor, brick & server-rack walls, sunlit window, potted plants, coffee bar, bookshelves, mission log whiteboard.
  - 6 detailed 3D desks with glowing monitors (animated screen canvas), desk lamps, chairs, and animated voxel/pixel bot characters (typing motion when `working`, idle coffee-bar/reading animation when `idle`, amber alert when `awaiting`).
  - Glowing data pulses traveling between CEO Brain -> Marketing Lead -> Bot desks.
  - Raycaster hover highlight + HTML overlay speech bubbles + click-to-open `/departments/marketing/agents/[botId]` in a new tab!
- [ ] **Step 3: Wrap in `OfficeRoom` with WebGL fallback and status strip; verify `npx tsc --noEmit` & commit**

---

### Task 4: Real Credential-Validated Connectors (WordPress, Meta, Blogger, Webhook, GA4, Resend)

**Files:**
- Create: `lib/marketing/connector-schemas.ts`, `lib/marketing/connector-schemas.check.mjs`, `app/api/marketing/connections/test/route.ts`
- Modify: `components/marketing/connectors-tab.tsx`, `app/api/marketing/connections/route.ts`

- [ ] **Step 1: Write failing check `lib/marketing/connector-schemas.check.mjs` validating required fields per platform**
  Assert WordPress requires `site_url`, `username`, `application_password`; Meta/FB/IG/Ads requires `access_token` + target ID; Blogspot requires `blog_id` + `access_token`; Custom Webhook requires `endpoint_url` + `hmac_secret` (`isPublicHttpsUrl`).
- [ ] **Step 2: Run check to verify RED, then implement `lib/marketing/connector-schemas.ts` to pass GREEN**
- [ ] **Step 3: Implement `POST /api/marketing/connections/test`**
  Verifies live credentials against WordPress (`/wp-json/wp/v2/users/me`), Meta Graph (`/v25.0/me`), Blogger (`/v3/blogs/{blogId}`), Resend (`/domains`), and Custom Webhook (signed `X-AiCEO-Signature` ping), saving encrypted/server-only config via `getServiceSupabase()` only on success.
- [ ] **Step 4: Upgrade `components/marketing/connectors-tab.tsx` with a real per-platform credential modal ("Test & Connect")**
- [ ] **Step 5: Run all `*.check.mjs`, `npx tsc --noEmit`, and `npm run build`; commit**

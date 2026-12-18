# Phase 4: `ilamy-calendar`, Durable Scheduler, Direct Social Connectors & GA4 Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a visual `/calendar` planner using audited MIT `kcsujeet/ilamy-calendar`, a durable `workflow`-based post scheduler with frequency caps, direct OAuth social connectors (LinkedIn, X, Instagram), and live GA4 Data API + Measurement Protocol analytics replacing `lib/world/simulate.ts`.

**Architecture:** Install `ilamy-calendar` (MIT) for `/calendar` with channel resource lanes and drag-and-drop rescheduling. Build `workflows/publish.ts` using durable `sleep()` and atomic `approved -> publishing` Postgres claims. Extract Instagram/Pages/Threads publishing patterns from audited MIT `oliverames/meta-mcp-server`, extend `lib/connectors/linkedin.ts`, add `lib/connectors/social/x.ts`, and wire `lib/connectors/ga4.ts` into `workflows/campaign.ts`.

**Tech Stack:** `ilamy-calendar` (MIT), Vercel `workflow`, LinkedIn Posts/Documents API, X API v2 PKCE, Meta Graph API, GA4 Data API v1 + Measurement Protocol.

**Spec:** [`docs/marketing-growth/04-campaign-management-and-analytics.md`](../../marketing-growth/04-campaign-management-and-analytics.md), [`docs/marketing-growth/06-social-and-cms-publishing.md`](../../marketing-growth/06-social-and-cms-publishing.md), [`2026-12-07-repo-security-audit-and-extraction.md`](./2026-12-07-repo-security-audit-and-extraction.md)

## Global Constraints

- **No paid scheduler SaaS:** Scheduling uses `Ai-CEO`'s native `workflow` `sleep()` + Postgres; social publishing uses direct platform APIs.
- **No double-posting:** Every scheduled publish uses an `idempotency_key` and atomic `approved -> publishing` status claim.
- **Service-role-only token storage:** `social_accounts` tokens are accessed only via `getServiceSupabase()`.

## Review Focus

- **Timezone / frequency-cap collision:** >2 posts scheduled on same channel/day or <4h apart -> `nextAvailableSlot()` auto-shifts slot.
- **Workflow retry after publish:** `approved -> publishing` atomic update affects 0 rows on retry -> second run exits cleanly without reposting.
- **GA4 `(other)` cardinality bloat:** Non-UTM query params on `landingPagePlusQueryString` -> stripped before storing `campaign_metrics`.
- **GA4 MP silent `204` schema error:** Dispatching invalid MP payload -> pre-validate against `/debug/mp/collect` in dev/test.
- **Expired social OAuth token:** Token near expiry -> refresh automatically or fail closed with reconnect prompt on `/connections`.

---

### Task 1: Embed `kcsujeet/ilamy-calendar` & Strict UTM Taxonomy

**Files:**
- Create: `supabase/migrations/20261207030000_calendar_and_ga4.sql`, `lib/marketing/utm.ts`, `app/calendar/page.tsx`, `app/api/calendar/route.ts`, `components/marketing-calendar.tsx`
- Modify: `package.json` (`@ilamy/calendar` or `ilamy-calendar`), `components/site-header.tsx`
- Test: `lib/marketing/utm.check.mjs`

**Interfaces:**
- Produces: `buildUtmUrl(baseUrl, params)`, `GET /api/calendar`, `PATCH /api/calendar`, `/calendar` page.

- [ ] **Step 1: Install `ilamy-calendar` (MIT)**
- [ ] **Step 2: Write failing check `lib/marketing/utm.check.mjs`**
- [ ] **Step 3: Run check to verify RED**
- [ ] **Step 4: Implement migration, `utm.ts`, `/api/calendar`, `components/marketing-calendar.tsx`, `/calendar` page, and sidebar link**
- [ ] **Step 5: Run `node lib/marketing/utm.check.mjs` to verify GREEN and commit**

### Task 2: Durable Post Scheduler & Frequency Cap Engine

**Files:**
- Create: `lib/marketing/schedule.ts`, `workflows/publish.ts`
- Modify: `lib/policy/approvals.ts`
- Test: `lib/marketing/schedule.check.mjs`

**Interfaces:**
- Produces: `nextAvailableSlot(scheduledFor, existingSlots, timezone, maxPerDay)`, `publishScheduledContentWorkflow(contentId)`.

- [ ] **Step 1: Write failing check `lib/marketing/schedule.check.mjs`**
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Implement `schedule.ts` and `workflows/publish.ts`**
- [ ] **Step 4: Run `node lib/marketing/schedule.check.mjs` to verify GREEN and commit**

### Task 3: Direct Social Connectors (LinkedIn, X, Instagram/Meta Pages)

**Files:**
- Create: `supabase/migrations/20261207040000_social_accounts.sql`, `lib/connectors/social/types.ts`, `lib/connectors/social/x.ts`, `lib/connectors/social/instagram.ts`, `app/api/social/oauth/[provider]/route.ts`
- Modify: `lib/connectors/linkedin.ts`, `lib/tools/marketing.ts`, `lib/policy/budget.ts`, `app/connections/page.tsx`
- Test: `lib/connectors/social/types.check.mjs`

**Interfaces:**
- Produces: `SocialConnector` interface, `social_accounts` table, X credit metering in `budget.ts`, OAuth callback route.

- [ ] **Step 1: Write failing check `lib/connectors/social/types.check.mjs`**
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Implement `social_accounts` migration, `linkedin.ts` extensions, `x.ts`, `instagram.ts` (cleanly extracted from audited `oliverames/meta-mcp-server`), and `/connections` UI**
- [ ] **Step 4: Run `node lib/connectors/social/types.check.mjs` to verify GREEN and commit**

### Task 4: GA4 Data API + Measurement Protocol (Replacing `simulate.ts`)

**Files:**
- Create: `lib/connectors/ga4.ts`, `workflows/analytics.ts`
- Modify: `lib/kpis/intake.ts`, `lib/world/simulate.ts`, `workflows/campaign.ts`
- Test: `lib/connectors/ga4.check.mjs`

**Interfaces:**
- Produces: `fetchGa4Report(...)`, `sendGa4MpEvent(...)`, `IntakeSource` with `"ga4"`.

- [ ] **Step 1: Write failing check `lib/connectors/ga4.check.mjs`**
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Implement `ga4.ts`, `workflows/analytics.ts`, and gate `simulateKpiEffect` behind demo mode**
- [ ] **Step 4: Run `node lib/connectors/ga4.check.mjs` and `node lib/kpis/intake.check.mjs` to verify GREEN and commit**

### Task 5: Phase 4 Integration & Verification Gate

- [ ] **Step 1: Integration test — `/calendar` drag-and-drop -> `workflows/publish.ts` dry-run -> GA4 intake**
  Verify `/calendar` renders `content_items` across channel lanes, `PATCH /api/calendar` updates `scheduled_for`, scheduler enforces caps, and GA4 normalizer outputs valid `kpi_snapshots` rows.
- [ ] **Step 2: Run `npm run lint` and `npm run build`**
  Expected: Exit `0`.

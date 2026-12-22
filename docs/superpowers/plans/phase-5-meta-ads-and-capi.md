# Phase 5: Free Direct Meta Business + Facebook Ads + CAPI & Fatigue Guardrails Plan

> **Update, 2026-12-22:** read-only reporting and tired-ad checks now exist in `lib/meta-ads/` (see [`docs/meta-ads-reporting.md`](../../meta-ads-reporting.md)). Before starting this plan, note that `oliverames/meta-mcp-server`, the source named below, has been archived by its author.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect `Ai-CEO` directly to Meta Business Suite & Facebook Ads Manager at **$0 platform fee** by extracting the audited MIT modules from `oliverames/meta-mcp-server`, enforcing `adSpendBlockedReason()` spend caps, wiring Sales stage transitions to Meta Conversions API (CAPI), and automating learning-phase-safe creative fatigue detection.

**Architecture:** Extract `services/api.ts`, `tool-errors.ts`, `utils.ts`, and `tools/{ads,ad_library,audiences,conversions,insights}.ts` from `oliverames/meta-mcp-server` (excluding `op-fallback.ts`, `error-reporting.ts`, and `charts.ts`) into `lib/connectors/meta/`. Separate paid media budgets from LLM token budgets, default all ad operations to sandbox/dry-run until explicitly enabled, and run 6h durable insight syncs via `workflows/meta-ads-sync.ts`.

**Tech Stack:** TypeScript, Meta Graph / Marketing API (`META_GRAPH_API_VERSION`), Meta Conversions API (CAPI), Supabase (`meta_*` tables), Vercel `workflow`.

**Spec:** [`docs/marketing-growth/05-paid-acquisition-meta-ads.md`](../../marketing-growth/05-paid-acquisition-meta-ads.md), [`2026-12-07-repo-security-audit-and-extraction.md`](./2026-12-07-repo-security-audit-and-extraction.md)

## Global Constraints

- **Separate spend caps:** `adSpendBlockedReason()` enforces daily & campaign ad spend independently of `DAILY_COST_CAP_USD`.
- **Mandatory founder approval:** `launch_meta_campaign` and `update_meta_budget` are `public: true` and always require founder approval.
- **No `DELETE` calls:** Only reversible `PAUSED` status updates are permitted.
- **Sandbox by default:** `is_sandbox = true` and `test_event_code` until live ad account mode is explicitly enabled.

## Review Focus

- **Premature pause during Meta learning phase:** `ageHours < 72 || impressions < 1000` -> `evaluateAdFatigue()` must return `hold_learning`.
- **Budget cap breach:** `activeDailySpend + additionalDailyUsd > dailyAdCapUsd` -> `adSpendBlockedReason()` denies before API call.
- **CAPI PII hashing & dedup:** Email/phone not lowercase-trimmed SHA-256 or missing `event_id` -> normalize deterministically before `POST /{pixel_id}/events`.
- **Meta API rate limit (`X-Business-Use-Case-Usage` >= 75%):** Connector must back off cleanly and retry via durable workflow step.
- **Unvetted ad copy:** Ad creative contains `never_say` phrase or ungrounded claim -> `checkPolicy()` blocks before approval.

---

### Task 1: Meta Ads Schema & Separate Paid Spend Cap (`adSpendBlockedReason`)

**Files:**
- Create: `supabase/migrations/20261207050000_meta_ads.sql`
- Modify: `lib/policy/budget.ts`, `lib/policy/check.ts`, `lib/agents/registry.ts`
- Test: `lib/policy/meta-budget.check.mjs`

**Interfaces:**
- Produces: `meta_ad_accounts`, `meta_tokens` (service-role only), `meta_campaigns`, `meta_ad_sets`, `meta_ads`, `meta_insights_daily`, `meta_capi_events`; `adSpendBlockedReason(businessId, additionalDailyUsd)`.

- [ ] **Step 1: Write failing check `lib/policy/meta-budget.check.mjs`**
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Implement migration, `adSpendBlockedReason()`, and register `draft_meta_ad_creative`, `launch_meta_campaign` (`public: true`), `update_meta_budget` (`public: true`), `pause_meta_ad` in `registry.ts`**
- [ ] **Step 4: Run `node lib/policy/meta-budget.check.mjs` to verify GREEN and commit**

### Task 2: Extract Clean Meta Graph/Ads/CAPI Client & Fatigue Guardrails

**Files:**
- Create: `lib/connectors/meta/api.ts`, `lib/connectors/meta/ads.ts`, `lib/connectors/meta/conversions.ts`, `lib/connectors/meta/insights.ts`, `workflows/meta-ads-sync.ts`
- Modify: `lib/sales/pipeline.ts` (emit CAPI events on `discovery` / `closed_won`)
- Test: `lib/connectors/meta/ads.check.mjs`

**Interfaces:**
- Produces: `createMetaCampaignHierarchy(...)`, `sendMetaCapiEvent(...)`, `evaluateAdFatigue(insight, ageHours)`.

- [ ] **Step 1: Write failing check `lib/connectors/meta/ads.check.mjs`**
  Assert: learning-phase hold (`ageHours < 72 || impressions < 1000`), fatigue trigger (`frequency > 2.5` + CTR drop >= 25%), and CAPI SHA-256 normalization.
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Extract clean MIT modules from `oliverames/meta-mcp-server` into `lib/connectors/meta/` (excluding `op-fallback.ts`, `error-reporting.ts`, `charts.ts`), implement `workflows/meta-ads-sync.ts`, and wire Sales CAPI hook**
- [ ] **Step 4: Run `node lib/connectors/meta/ads.check.mjs` to verify GREEN and commit**

### Task 3: Phase 5 & Full-System Final Verification Gate

- [ ] **Step 1: Run all `lib/**/*.check.mjs` unit tests across the entire repo**
  Run: `Get-ChildItem -Recurse -Filter *.check.mjs | ForEach-Object { node $_.FullName }`
  Expected: Every check script exits `0`.
- [ ] **Step 2: Run `npm run lint` and `npm run build`**
  Expected: 0 lint errors and clean Next.js production build.
- [ ] **Step 3: Run end-to-end dry-run smoke test**
  Verify Objective -> CEO Plan -> SEO/Creative Draft -> Claim/Policy Gate -> Approval -> `/calendar` -> Dry-run Publish -> GA4/Meta Insights ingest loop.

# Phase 1: Product & Market Intelligence, Hybrid Search & Claims Grounding Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ground all Marketing and CEO decisions in verified product facts, a Claims Library (FTC compliance), hybrid semantic+keyword search, competitor/review intelligence, and ODI-scored market gaps.

**Architecture:** Add `pgvector` + `tsvector` Reciprocal Rank Fusion (`search_documents_hybrid`) and `claims_library` / `competitors` / `market_gaps` / `kpi_tree_nodes` tables. Enforce deterministic `validateClaims()` inside `checkPolicy()` before any draft reaches founder approval, and inject approved Messaging House + top ODI gaps into `planForObjective()`.

**Tech Stack:** Postgres (`pgvector` + GIN `tsvector`), TypeScript, Zod, Next.js API routes, Vercel `workflow`.

**Spec:** [`docs/marketing-growth/01-product-market-intelligence.md`](../../marketing-growth/01-product-market-intelligence.md)

## Global Constraints

- **Zero hallucinated stats:** `validateClaims()` must block any percentage, dollar figure, or guarantee in `public: true` drafts not backed by an active `claims_library` row.
- **No destructive overwrites:** Messaging House updates create a new versioned row and require founder approval.
- **Tenant isolation:** All hybrid RRF queries filter strictly by `p_business_id`.

## Review Focus

- **Ungrounded numeric claim:** Draft says `"300% ROI"` when absent from `claims_library` -> `validateClaims()` returns `ok: false`.
- **Expired claim:** Claim `expires_at` is in the past -> `validateClaims()` rejects with `expired` reason.
- **Empty competitor diff:** Re-crawling unchanged page with identical SHA-256 `content_hash` -> no duplicate snapshot row inserted.
- **ODI math boundary:** `satisfaction > importance` (e.g. `importance=5, satisfaction=8`) -> `odiScore` clamps regret at `0`, returning `5`.
- **Missing embedding key:** Hybrid search falls back gracefully to `tsvector` FTS (`search_documents`) if embedding generation is unconfigured.

---

### Task 1: Intelligence & Claims Library Schema Migration

**Files:**
- Create: `supabase/migrations/20261207000000_marketing_intelligence.sql`

**Interfaces:**
- Produces: Tables `document_chunks`, `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps`, `kpi_tree_nodes`; SQL RPC `search_documents_hybrid`.

- [ ] **Step 1: Write `20261207000000_marketing_intelligence.sql`**
  Enable `vector`, create tables, HNSW + GIN indexes, `search_documents_hybrid` RRF function, and `documents` versioning columns.
- [ ] **Step 2: Apply migration to Supabase and verify tables exist**
  Run: `supabase db push` — Expected: Exit `0`.

### Task 2: Deterministic Claim Grounding Validator (`validateClaims`)

**Files:**
- Create: `lib/marketing/claims.ts`
- Modify: `lib/policy/check.ts`
- Test: `lib/marketing/claims.check.mjs`

**Interfaces:**
- Produces: `validateClaims(text: string, approvedClaims: ClaimRecord[], now?: Date): { ok: boolean; ungrounded: string[]; expired: string[] }`

- [ ] **Step 1: Write failing unit test `lib/marketing/claims.check.mjs`**
  Assert: active claim `"60 days"` passes; ungrounded `"300% ROI"` fails; expired claim fails; `never_say` phrase fails.
- [ ] **Step 2: Run `node lib/marketing/claims.check.mjs` to verify RED**
  Expected: FAIL (`Cannot find module`).
- [ ] **Step 3: Implement `validateClaims` in `lib/marketing/claims.ts` and hook into `checkPolicy()` in `lib/policy/check.ts`**
- [ ] **Step 4: Run `node lib/marketing/claims.check.mjs` and `node lib/policy/rules.check.mjs` to verify GREEN**
  Expected: Both PASS.
- [ ] **Step 5: Commit**

### Task 3: ODI Gap Scoring, Competitor Diffing & Intelligence Workflow

**Files:**
- Create: `lib/intelligence/odi.ts`, `lib/intelligence/competitors.ts`, `workflows/intelligence.ts`
- Modify: `lib/agents/registry.ts`, `lib/agents/ceo.ts`, `lib/knowledge/search.ts`
- Test: `lib/intelligence/odi.check.mjs`

**Interfaces:**
- Produces: `odiScore(importance: number, satisfaction: number): number`, `hasContentChanged(prevHash: string | null, nextContent: string): { changed: boolean; hash: string }`, 6 `REGISTRY.marketing.tools` entries.

- [ ] **Step 1: Write failing unit test `lib/intelligence/odi.check.mjs`**
  Assert `odiScore(9, 3) === 15`, `odiScore(5, 8) === 5`, and `hasContentChanged` SHA-256 behavior.
- [ ] **Step 2: Run `node lib/intelligence/odi.check.mjs` to verify RED**
- [ ] **Step 3: Implement `odi.ts`, `competitors.ts`, `workflows/intelligence.ts`, and wire into `registry.ts`, `ceo.ts`, `search.ts`**
- [ ] **Step 4: Run `node lib/intelligence/odi.check.mjs` to verify GREEN**
- [ ] **Step 5: Commit**

### Task 4: Phase 1 Integration & Verification Gate

- [ ] **Step 1: Integration test — Policy Gate + Claims Library**
  Insert a sample `claims_library` row and test `checkPolicy()` against an ungrounded draft (`blocked`) vs a grounded draft (`in_review`).
- [ ] **Step 2: Integration test — Knowledge hybrid/FTS fallback & CEO prompt**
  Verify `searchKnowledge()` returns Messaging House + Claims and `npm run lint` + `npm run build` pass.

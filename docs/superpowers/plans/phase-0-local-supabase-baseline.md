# Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Boot `Ai-CEO` locally on `http://localhost:3000` without Docker by wiring `.env.local` to the hosted Supabase project (`dgprbkvnnmbshguqjjgf`), applying all existing migrations + seed data, and verifying all baseline checks.

**Architecture:** Next.js runs natively on Node.js (`v24.14.1`) and connects over HTTPS to hosted Supabase (`dgprbkvnnmbshguqjjgf`) via gitignored `.env.local`. Existing `supabase/config.toml` and `supabase/migrations/` remain untouched so Docker-enabled machines continue to work with `npx supabase start`.

**Tech Stack:** Next.js 16.4, Supabase (`@supabase/supabase-js`, Supabase CLI), Node.js v24.

**Spec:** [`README.md`](../../../README.md), [`AGENTS.md`](../../../AGENTS.md)

## Global Constraints

- **Zero Docker changes:** Never modify `supabase/config.toml` or break `npx supabase start` compatibility.
- **No committed secrets:** `.env.local` must remain gitignored (`.gitignore` line 34).
- **Evidence before claims:** Verify `localhost:3000` HTTP 200 and seeded OyeLabs row counts before marking Phase 0 done.

## Review Focus

- **Missing `SUPABASE_SERVICE_ROLE_KEY`:** `lib/supabase/admin.ts` throws on `/connections` OAuth if unset — verify all 3 env vars in `.env.local`.
- **Empty database after link:** `supabase db push` applies schema migrations but does not run `seed.sql` automatically — verify `businesses` has the OyeLabs row.
- **Claude CLI auth:** `claude -p` fails if not logged in — verify `claude --version` / dry check.

---

### Task 1: Configure `.env.local` & Push Schema + Seed

**Files:**
- Create: `.env.local` (gitignored)
- Read: `lib/supabase/server.ts`, `lib/supabase/admin.ts`, `supabase/seed.sql`

**Interfaces:**
- Produces: `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

- [ ] **Step 1: Write `.env.local` (gitignored) for `dgprbkvnnmbshguqjjgf`**
  Populate `NEXT_PUBLIC_SUPABASE_URL=https://dgprbkvnnmbshguqjjgf.supabase.co`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] **Step 2: Verify `.env.local` is ignored by git**
  Run: `git status --short` — Expected: `.env.local` does NOT appear.
- [ ] **Step 3: Push existing 21 migrations and apply `supabase/seed.sql`**
  Run: `supabase link --project-ref dgprbkvnnmbshguqjjgf; supabase db push` and ensure `supabase/seed.sql` is applied via SQL Editor or Supabase MCP.

### Task 2: Phase 0 Unit, Build & Live Local Integration Gate

**Files:**
- Test: All 11 existing `lib/**/*.check.mjs` scripts, `npm run build`, `http://localhost:3000`

- [ ] **Step 1: Run all 11 baseline unit checks**
  Run: `Get-ChildItem -Recurse -Filter *.check.mjs | ForEach-Object { node $_.FullName }`
  Expected: All 11 exit `0`.
- [ ] **Step 2: Run production build check**
  Run: `npm run build`
  Expected: Exit `0`.
- [ ] **Step 3: Start dev server and verify live integration**
  Run: `npm run dev` and verify `GET http://localhost:3000` returns HTTP 200 rendering the seeded OyeLabs Overview dashboard (KPI cards, objectives, org map) with zero `supabaseUrl is required` errors.

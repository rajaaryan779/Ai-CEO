# Open-Source Repository Security Audit & Feature Extraction Report

**Date:** 2026-12-07  
**Audited Location:** Scratch clone directory (`scratch/repos/`) — nothing copied into `Ai-CEO` source yet.

---

## 1. Executive Selection (Only the Repos We Need)

| Need | Selected Repo | License | Security Verdict | Why Selected / Rejected |
|---|---|---|---|---|
| **Calendar & Scheduler UI** | `kcsujeet/ilamy-calendar` | **MIT** | **PASS (Clean)** | React + TypeScript + Tailwind v4 + shadcn/ui (~52 KB gzipped). Month/Week/Day/Year + Resource lanes + drag-and-drop. |
| **Meta Business + Facebook Ads + IG + Threads + CAPI (Free, Direct)** | `oliverames/meta-mcp-server` | **MIT** | **PASS (Clean)** | Single repo covering **200 tools** across Facebook Pages, Ads Manager, Conversions API (CAPI), Ad Library, Audiences, Insights, Instagram, and Threads. Connects **directly to `graph.facebook.com` for free** with your Meta System User / OAuth token (no paid SaaS middleman). |
| **Meta Ads (Secondary Reference)** | `hashcott/meta-ads-mcp-server` | **MIT** | **PASS (Clean)** | Clean 19-file TypeScript Ads-only server (`budget-schedules.ts`, `targeting.ts`, `activities.ts`). Useful reference for budget schedules, though `oliverames/meta-mcp-server` is more complete. |
| **Social Scheduler** | `hermoso-ai/social-scheduler` | **MIT** | **REJECTED (Backend)** | Depends on `@hermoso/sdk` (`https://app.hermoso.ai`), a hosted external API. Do **not** extract backend; UI composer/heatmap ideas only. |
| **Multi-Channel Planner** | `gitroomhq/postiz-app` | **AGPL-3.0** | **NOT VENDORED** | AGPL-3.0 copyleft license; keep strictly as an optional isolated external MCP sidecar only if TikTok/Bluesky/YouTube are needed later. |

---

## 2. Static Security Audit Findings

Scanned all `*.ts`, `*.tsx`, `*.js`, `*.jsx`, `*.mjs`, `*.cjs`, and `package.json` files (excluding `node_modules`, `.git`, `dist`, `build`) for `preinstall`/`postinstall` scripts, `eval()`, `new Function`, `child_process`/`exec`/`spawn`, `atob`/`fromCharCode`, `.ssh`/`.aws`/env harvesting, and unexpected outbound URLs.

1. **`kcsujeet/ilamy-calendar` (505 files scanned):**
   - `child_process` (`spawn`, `spawnSync`) appears **only** in the Playwright E2E test runner (`run-both.ts`).
   - All `http(s)://` URLs are documentation comments (`fullcalendar.io`, `react.dev`, `web.dev`, `vite.dev`, `astro.build`, `ilamy.dev`).
   - Core `@ilamy/calendar` package has **zero** dynamic code execution, **zero** telemetry, and **zero** unexpected network calls.

2. **`oliverames/meta-mcp-server` (30 files scanned):**
   - `src/op-fallback.ts`: uses `execFileSync("op", ["read", opRef], ...)` solely as an optional 1Password CLI fallback when `process.env[envVar]` is empty (fails silently if `op` is absent). **We will exclude `op-fallback.ts` when extracting.**
   - `src/error-reporting.ts`: optional `@sentry/node` import that is a complete **no-op unless `SENTRY_DSN` is explicitly set**, and includes `scrubEvent()` to strip Meta account data. **We will exclude `error-reporting.ts` when extracting.**
   - `src/tools/charts.ts`: constructs `https://quickchart.io/chart` URLs. **We will exclude `charts.ts` when extracting** (Ai-CEO renders charts natively).
   - Zero `eval()`, zero `postinstall` scripts, zero credential exfiltration.

3. **`hashcott/meta-ads-mcp-server` (19 files scanned):**
   - **0** suspicious pattern hits and **0** unexpected outbound URLs. Dependencies are strictly `@modelcontextprotocol/sdk`, `axios`, `express`, and `zod`.

4. **`hermoso-ai/social-scheduler` (22 files scanned):**
   - `middleware.ts:11`: benign `atob(header.slice(6))` for Basic Auth header decoding.
   - Outbound calls target `https://app.hermoso.ai` via `@hermoso/sdk` — reason for rejecting as a standalone backend.

---

## 3. Exact Feature Extraction Blueprint

### A. From `kcsujeet/ilamy-calendar` → `Ai-CEO` (`/calendar`)
- **Keep:** `@ilamy/calendar` core (Month, Week, Day, Resource views by channel, drag-and-drop `onEventDrop` / `onEventResize`, timezone support).
- **Drop:** Demo/website/Astro docs apps and Playwright harness.
- **Destination:** `components/marketing-calendar.tsx` + `app/calendar/page.tsx` + `app/api/calendar/route.ts`.

### B. From `oliverames/meta-mcp-server` → `Ai-CEO` (`lib/connectors/meta/`)
- **Keep (MIT, clean):**
  - `src/services/api.ts`, `tool-errors.ts`, `utils.ts` (Meta Graph API client + pagination + error normalization)
  - `src/tools/ads.ts` (Campaigns, Ad Sets, Ads, Creatives)
  - `src/tools/conversions.ts` (Conversions API / CAPI server-side events)
  - `src/tools/insights.ts` (Campaign/Ad/Page/IG insights)
  - `src/tools/audiences.ts` (Custom & Lookalike audiences)
  - `src/tools/ad_library.ts` (Competitor Ad Library research)
  - `src/tools/pages.ts`, `instagram.ts`, `threads.ts` (Direct Facebook Page, Instagram, and Threads publishing)
- **Drop:** `op-fallback.ts`, `error-reporting.ts`, `charts.ts`, `commerce.ts`.
- **How it connects to Meta Business for FREE (no paid middleman):**
  1. Create a free app in **Meta for Developers** (`developers.facebook.com`).
  2. In **Meta Business Suite → Business Settings → System Users**, generate a System User token with `ads_management`, `ads_read`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, and `business_management`.
  3. Store the token in `Ai-CEO`'s server-only `meta_tokens` table (or `META_ACCESS_TOKEN` in `.env.local`). Calls go directly from `Ai-CEO` to `https://graph.facebook.com/` at **$0 platform fee**.
  4. All spend-bearing or public calls remain gated by `Ai-CEO`'s `checkPolicy()` and `adSpendBlockedReason()`.

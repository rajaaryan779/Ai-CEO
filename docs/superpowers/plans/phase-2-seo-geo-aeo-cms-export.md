# Phase 2: SEO / GEO / AEO, Multi-CMS Publishing & PDF/Word Export Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver full-stack Search & AI Visibility (SEO + GEO + AEO), a unified Multi-CMS publishing pipeline (WordPress REST/MCP, Blogspot/Blogger API v3, Ghost, Webflow, Custom Signed Webhook + IndexNow), GSC/CrUX decay monitoring, and one-click PDF / Word (`.docx`) blog downloads.

**Architecture:** Extend `lib/marketing/seo.ts` with deterministic GEO/AEO scoring and Schema.org JSON-LD generation, add `/llms.txt` route, unify CMS adapters under `lib/connectors/cms/` with `dry_run` fallback when keys are unset, and add `lib/marketing/export.ts` using MIT `docx` + `@turbodocx/html-to-docx` + PDF generation.

**Tech Stack:** TypeScript, Next.js 16.4, `docx` (MIT), `@turbodocx/html-to-docx` (MIT), WordPress REST API / MCP, Google Blogger API v3, GSC + CrUX API, IndexNow.

**Spec:** [`docs/marketing-growth/02-seo-geo-aeo-optimization.md`](../../marketing-growth/02-seo-geo-aeo-optimization.md), [`docs/marketing-growth/06-social-and-cms-publishing.md`](../../marketing-growth/06-social-and-cms-publishing.md)

## Global Constraints

- **All CMS actions remain draft -> gate -> approve -> publish:** `publish_article` (`public: true`) only publishes approved `content_items` that pass `scoreGeoAeo()` and `validateClaims()`.
- **Dry-run safety:** WordPress, Blogspot, Ghost, Webflow, Custom Webhook, GSC, and IndexNow return `{ dry_run: true }` when credentials are absent.
- **No HTML 200 on `/llms.txt`:** Route must serve `Content-Type: text/markdown; charset=utf-8`.

## Review Focus

- **Keyword stuffing / thin article:** `keywordDensity > 2.5%` or `internalLinks < 2` -> `scoreGeoAeo()` fails lint before approval.
- **Missing answer capsule for AEO:** No 40–60 word direct-answer summary block -> flagged in `aeo_checks`.
- **Custom webhook tampering:** Receiver verifies `X-AiCEO-Signature` HMAC-SHA256 using `crypto.timingSafeEqual`.
- **Corrupted `.docx` or `.pdf` download:** Export endpoint must return valid `PK` (ZIP/DOCX) and `%PDF-` headers with `Content-Disposition: attachment`.
- **GSC decay threshold:** Only trigger `plan_seo_refresh` when position drops >=3 spots or clicks drop >=20% over 28d.

---

### Task 1: SEO / GEO / AEO Migration, Lint & `/llms.txt`

**Files:**
- Create: `supabase/migrations/20261207010000_seo_geo_aeo.sql`, `app/llms.txt/route.ts`
- Modify: `lib/marketing/seo.ts`, `lib/policy/check.ts`, `lib/agents/registry.ts`, `lib/tools/marketing.ts`
- Test: `lib/marketing/seo.check.mjs`

**Interfaces:**
- Produces: `scoreGeoAeo(html: string, keyword: string)`, `buildArticleJsonLd(...)`, `GET /llms.txt`.

- [ ] **Step 1: Extend `lib/marketing/seo.check.mjs` with failing GEO/AEO & JSON-LD assertions**
- [ ] **Step 2: Run `node lib/marketing/seo.check.mjs` to verify RED**
- [ ] **Step 3: Implement migration, `scoreGeoAeo`, `buildArticleJsonLd`, `app/llms.txt/route.ts`, and `checkPolicy()` article gate**
- [ ] **Step 4: Run `node lib/marketing/seo.check.mjs` to verify GREEN**
- [ ] **Step 5: Commit**

### Task 2: Multi-CMS Adapters (WordPress REST/MCP, Blogspot, Custom Webhook) & IndexNow

**Files:**
- Create: `lib/connectors/cms/types.ts`, `lib/connectors/cms/blogger.ts`, `lib/connectors/cms/webhook.ts`, `lib/connectors/cms/indexnow.ts`, `lib/connectors/gsc.ts`, `workflows/seo-sync.ts`
- Modify: `lib/connectors/wordpress.ts`, `app/connections/page.tsx`
- Test: `lib/connectors/cms/indexnow.check.mjs`, `lib/connectors/cms/webhook.check.mjs`

**Interfaces:**
- Produces: `CmsConnector` (`publishPost`, `uploadMedia`), `signWebhookPayload`, `submitIndexNow`, `syncGscAndCruxStep`.

- [ ] **Step 1: Write failing checks `indexnow.check.mjs` and `webhook.check.mjs`**
- [ ] **Step 2: Run checks to verify RED**
- [ ] **Step 3: Implement `blogger.ts` (Blogger API v3), `webhook.ts` (HMAC-SHA256), `indexnow.ts`, `gsc.ts`, `workflows/seo-sync.ts`, and `/connections` CMS UI**
- [ ] **Step 4: Run checks to verify GREEN**
- [ ] **Step 5: Commit**

### Task 3: Downloadable Blog Export (Word `.docx` & PDF)

**Files:**
- Create: `lib/marketing/export.ts`, `app/api/content/[id]/export/route.ts`
- Modify: `package.json` (`docx`, `@turbodocx/html-to-docx`), `app/page.tsx`
- Test: `lib/marketing/export.check.mjs`

**Interfaces:**
- Produces: `exportArticleDocx(...)`, `exportArticlePdf(...)`, `GET /api/content/[id]/export?format=docx|pdf|md|html`.

- [ ] **Step 1: Install `docx` and `@turbodocx/html-to-docx` (MIT)**
- [ ] **Step 2: Write failing check `lib/marketing/export.check.mjs`**
  Assert `exportArticleDocx` starts with `PK` and `exportArticlePdf` starts with `%PDF-`.
- [ ] **Step 3: Run `node lib/marketing/export.check.mjs` to verify RED**
- [ ] **Step 4: Implement `export.ts`, `/api/content/[id]/export/route.ts`, and download buttons on article cards**
- [ ] **Step 5: Run `node lib/marketing/export.check.mjs` to verify GREEN and commit**

### Task 4: Phase 2 Integration & Verification Gate

- [ ] **Step 1: Integration test — Draft -> GEO/AEO Gate -> Export -> Dry-Run CMS Publish**
  Verify `GET /llms.txt` returns `text/markdown`, `GET /api/content/[id]/export?format=docx` and `?format=pdf` return downloadable files, and `publish_article` dry-runs cleanly across WordPress, Blogspot, and Custom Webhook.
- [ ] **Step 2: Run `npm run lint` and `npm run build`**
  Expected: Exit `0`.

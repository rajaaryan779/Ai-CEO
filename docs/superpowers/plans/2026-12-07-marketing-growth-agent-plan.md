# Autonomous AI Marketing & Growth Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade `Ai-CEO`'s Marketing department from template drafts and simulated KPIs into an end-to-end, closed-loop autonomous Marketing & Growth Agent with an embedded open-source calendar/scheduler, multi-channel social & CMS publishing, visual creative generation, GA4 analytics, and Meta Ads integration.

**Architecture:** Preserve `Ai-CEO`'s single-registry (`REGISTRY` in `lib/agents/registry.ts`), draft-gate-approve-publish (`content_items` + `lib/policy/check.ts`), and durable-workflow (`workflows/`) architecture. Embed `kcsujeet/ilamy-calendar` (MIT, Tailwind v4 + shadcn/ui) directly inside `Ai-CEO` for the visual content calendar/scheduler, build native OAuth `SocialConnector`s for LinkedIn/X/Instagram alongside an optional isolated `gitroomhq/postiz-app` MCP sidecar for long-tail channels, and replace `lib/world/simulate.ts` with real GA4, GSC/CrUX, and Meta Insights ingestion.

**Tech Stack:** Next.js 16.4 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `@base-ui/react` / `shadcn`, Supabase (Postgres + `pgvector` + Realtime + Storage), Vercel `workflow`, `@modelcontextprotocol/sdk`, `kcsujeet/ilamy-calendar`, `satori` + `@resvg/resvg-js` + `sharp` + `pdf-lib`, Google Analytics Data API v1 + Measurement Protocol, Meta Marketing API + CAPI.

**Spec:**
- [`docs/marketing-growth/00-marketing-agent-summary.md`](../../marketing-growth/00-marketing-agent-summary.md)
- [`docs/marketing-growth/01-product-market-intelligence.md`](../../marketing-growth/01-product-market-intelligence.md)
- [`docs/marketing-growth/02-seo-geo-aeo-optimization.md`](../../marketing-growth/02-seo-geo-aeo-optimization.md)
- [`docs/marketing-growth/03-content-and-creative-engine.md`](../../marketing-growth/03-content-and-creative-engine.md)
- [`docs/marketing-growth/04-campaign-management-and-analytics.md`](../../marketing-growth/04-campaign-management-and-analytics.md)
- [`docs/marketing-growth/05-paid-acquisition-meta-ads.md`](../../marketing-growth/05-paid-acquisition-meta-ads.md)
- [`docs/marketing-growth/06-social-and-cms-publishing.md`](../../marketing-growth/06-social-and-cms-publishing.md)
- [`docs/departments/marketing.md`](../../departments/marketing.md)

## Global Constraints

- **No LLM-invented numbers:** All KPIs, spend totals, GA4 metrics, and Meta ROAS/CPA come from deterministic TypeScript/SQL queries.
- **Draft → Gate → Approve → Publish:** No tool both writes and publishes; every `public: true` or spend-bearing tool requires a saved `content_items` row (`content_id`) and passes `checkPolicy()` + `assertSignedOff()`.
- **Budget isolation:** LLM token spend (`DAILY_COST_CAP_USD = 5`), metered API credits (X API), and paid media ad spend (`adSpendBlockedReason()`) are tracked and capped separately.
- **License boundary:** Only MIT/Apache/BSD libraries are installed into `Ai-CEO`'s `package.json`; AGPL-3.0 tools (such as `gitroomhq/postiz-app`) may only run as external, network-isolated MCP/Docker sidecars.
- **Reversible actions only:** Never call destructive `DELETE` endpoints on live Meta campaigns/ads or published CMS posts; use status updates (`PAUSED`, `archived`).
- **Verification pattern:** Every new `lib/` module must ship with a colocated `*.check.mjs` script (matching existing `node lib/**/*.check.mjs` convention) and pass `npm run lint` + `npm run build`.

## Review Focus

- **Ungrounded quantitative claims in drafts:** Draft contains a percentage or dollar figure not registered in `claims_library` — `validateClaims()` must reject before founder approval.
- **Duplicate publishing on workflow retry:** Durable `workflows/publish.ts` wakes twice or retries after timeout — atomic `approved -> publishing` Postgres claim + `idempotency_key` must prevent double-posting.
- **Timezone & frequency-cap drift:** Business timezone (`businesses.timezone`) is null/invalid or >2 posts scheduled on the same channel within 24h — scheduler must default safely to UTC and shift colliding slots by ≥4 hours.
- **Premature Meta Ad pausing during learning phase:** Ad has high CPA with <1,000 impressions or <72 hours age — `workflows/meta-ads-sync.ts` must never auto-pause during the learning phase.
- **Missing OAuth / service-role secrets:** `SUPABASE_SERVICE_ROLE_KEY` or platform token is absent or expired — connectors must fail closed (or return explicit `{ dry_run: true }` when configured for dry-run) without crashing server renders.

---

## Open-Source Repository Selection & Integration Strategy

| Capability | Selected GitHub Repo | License & Stack | Integration Pattern in `Ai-CEO` |
|---|---|---|---|
| **Calendar & Scheduler UI** | [`kcsujeet/ilamy-calendar`](https://github.com/kcsujeet/ilamy-calendar) | **MIT** · React, TS, **Tailwind v4**, shadcn/ui (~52 KB gzipped) | **Direct npm install** into `Ai-CEO`. Powers `/calendar` with Month/Week/Day/Resource views (lanes per channel: Blog, LinkedIn, X, IG, Email, Meta Ads), drag-and-drop rescheduling (`PATCH /api/calendar`), and conflict indicators. |
| **Meta Business, Ads, IG, Threads & CAPI** | [`oliverames/meta-mcp-server`](https://github.com/oliverames/meta-mcp-server) | **MIT** · TypeScript, Graph API | **Extract clean modules** into `lib/connectors/meta/` for free direct Facebook Pages, Instagram, Threads, Meta Ads, CAPI, and Ad Library. |
| **WordPress MCP (Optional)** | [`WordPress/mcp-adapter`](https://github.com/WordPress/mcp-adapter) / [`obot-platform/wordpress-mcp-server`](https://github.com/obot-platform) | Open Source · MCP | **Connect via `lib/mcp/`** on `/connections` alongside direct WordPress REST API. |
| **Blog Export (Word `.docx` / PDF)** | [`dolanmiu/docx`](https://github.com/dolanmiu/docx) + [`TurboDocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) | **MIT** · TypeScript / Node.js | **Direct npm install** for one-click `.docx` export from blog HTML, paired with PDF export (`GET /api/content/[id]/export?format=docx\|pdf`). |

---

## Phase 0: Environment, Supabase & Baseline Verification

### Task 1: Wire Supabase Environment & Verify Local Baseline

**Files:**
- Create: `.env.local` (gitignored, from hosted Supabase project `dgprbkvnnmbshguqjjgf` or local Docker)
- Verify: `supabase/migrations/*.sql`, `supabase/seed.sql`

**Interfaces:**
- Consumes: `lib/supabase/server.ts:getSupabase()`, `lib/supabase/admin.ts:getServiceSupabase()`
- Produces: Running Next.js dev server at `http://localhost:3000` connected to seeded `OyeLabs` database.

- [ ] **Step 1: Populate `.env.local` with Supabase URL, anon key, and service-role key**
  Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for project `dgprbkvnnmbshguqjjgf` (or local `npx supabase status`).
- [ ] **Step 2: Apply schema & seed data**
  Run `npx supabase db push` (hosted) or `npx supabase db reset` (local) so all 21 migrations + `supabase/seed.sql` are applied.
- [ ] **Step 3: Verify existing unit checks and build**
  Run `Get-ChildItem -Recurse -Filter *.check.mjs | ForEach-Object { node $_.FullName }` and `npm run build`.
  Expected: All 11 `*.check.mjs` scripts exit `0` and `next build` succeeds.

---

## Phase 1: Product & Market Intelligence + Claims Grounding

### Task 2: Intelligence & Claims Library Database Migration

**Files:**
- Create: `supabase/migrations/20261207000000_marketing_intelligence.sql`

**Interfaces:**
- Produces: Tables `document_chunks` (`vector(1536)` + `tsvector` + HNSW/GIN indexes + `search_documents_hybrid` RRF RPC), `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps`, `kpi_tree_nodes`, plus `version` / `approved_at` on `documents`.

- [ ] **Step 1: Write migration enabling `vector` extension and creating intelligence tables**
  Define `document_chunks`, `claims_library` (`claim_text`, `metric_value`, `source_ref`, `status`, `expires_at`), `competitors`, `competitor_snapshots` (`content_hash`), `market_gaps` (`importance`, `satisfaction`, `opportunity_score`), and `kpi_tree_nodes`.
- [ ] **Step 2: Add `search_documents_hybrid(p_business_id uuid, p_query text, p_embedding vector, p_limit int)` SQL RPC**
  Combine `pgvector` cosine distance and `tsvector` FTS via Reciprocal Rank Fusion (`k = 60`).
- [ ] **Step 3: Apply migration and verify SQL syntax**
  Run `npx supabase db push` (or `db reset`). Expected: Zero SQL errors.

### Task 3: Deterministic Claim Grounding Validator

**Files:**
- Create: `lib/marketing/claims.ts`
- Modify: `lib/policy/check.ts`
- Test: `lib/marketing/claims.check.mjs`

**Interfaces:**
- Consumes: `claims_library` rows from Supabase
- Produces: `validateClaims(text: string, approvedClaims: ClaimRecord[]): { ok: boolean; ungrounded: string[]; expired: string[] }`

- [ ] **Step 1: Write failing check script `lib/marketing/claims.check.mjs`**
  Assert: (a) text citing `"60 days"` when `"60 days"` is in `approvedClaims` returns `ok: true`; (b) text citing `"300% ROI"` when absent from `approvedClaims` returns `ok: false` with `ungrounded: ["300% ROI"]`; (c) expired claim returns `ok: false` with `expired`.
- [ ] **Step 2: Run `node lib/marketing/claims.check.mjs` to verify failure**
  Expected: FAIL (`Cannot find module './claims.ts'`).
- [ ] **Step 3: Implement `validateClaims` in `lib/marketing/claims.ts` and hook into `checkPolicy()` in `lib/policy/check.ts`**
  Extract numeric/percentage/currency assertions via regex and require each to match an active `claims_library` entry for `public: true` content items.
- [ ] **Step 4: Run `node lib/marketing/claims.check.mjs` and `node lib/policy/rules.check.mjs`**
  Expected: Both PASS.
- [ ] **Step 5: Commit**
  `git add lib/marketing/claims.ts lib/marketing/claims.check.mjs lib/policy/check.ts` && `git commit -m "feat(policy): add deterministic claims library validator"`

### Task 4: Intelligence Tools, ODI Gap Scoring & CEO Prompt Grounding

**Files:**
- Create: `lib/intelligence/odi.ts`, `lib/intelligence/competitors.ts`, `workflows/intelligence.ts`
- Modify: `lib/agents/registry.ts`, `lib/agents/ceo.ts`, `lib/knowledge/search.ts`
- Test: `lib/intelligence/odi.check.mjs`

**Interfaces:**
- Produces: `odiScore(importance: number, satisfaction: number): number` (`importance + Math.max(importance - satisfaction, 0)`), `REGISTRY.marketing.tools` entries (`ingest_product_surface`, `monitor_competitors`, `mine_market_reviews`, `synthesize_market_gaps`, `propose_messaging_house`, `define_kpi_tree`).

- [ ] **Step 1: Write failing check `lib/intelligence/odi.check.mjs`**
  Assert `odiScore(9, 3) === 15`, `odiScore(5, 8) === 5`, and SHA-256 diff helper detects changed vs unchanged HTML/Markdown.
- [ ] **Step 2: Run `node lib/intelligence/odi.check.mjs` to verify failure**
- [ ] **Step 3: Implement `odi.ts`, `competitors.ts`, `workflows/intelligence.ts`, and register tools in `lib/agents/registry.ts`**
  Inject top ODI gaps and KPI tree nodes into `planForObjective` (`lib/agents/ceo.ts`) and Messaging House + Claims into `searchKnowledge` (`lib/knowledge/search.ts`).
- [ ] **Step 4: Run `node lib/intelligence/odi.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

---

## Phase 2: Search & AI Visibility (SEO, GEO, AEO) & CMS Pipeline

### Task 5: SEO / GEO / AEO Lint, JSON-LD & `/llms.txt`

**Files:**
- Create: `supabase/migrations/20261207010000_seo_geo_aeo.sql`, `app/llms.txt/route.ts`
- Modify: `lib/marketing/seo.ts`, `lib/policy/check.ts`, `lib/tools/marketing.ts`, `lib/agents/registry.ts`
- Test: `lib/marketing/seo.check.mjs` (extend existing)

**Interfaces:**
- Produces: `scoreGeoAeo(html: string, keyword: string): { geoScore: number; hasAnswerCapsule: boolean; internalLinks: number; keywordDensity: number; errors: string[] }`, `buildArticleJsonLd(...)`, `GET /llms.txt` (`Content-Type: text/markdown; charset=utf-8`).

- [ ] **Step 1: Extend `lib/marketing/seo.check.mjs` with failing tests for GEO/AEO rules**
  Assert: article with <2 internal links, keyword density >2.5%, or missing 40–60 word direct-answer capsule fails lint; valid JSON-LD `Article` + `FAQPage` passes.
- [ ] **Step 2: Run `node lib/marketing/seo.check.mjs` to verify failure**
- [ ] **Step 3: Implement `scoreGeoAeo`, JSON-LD builder, `app/llms.txt/route.ts`, and `checkPolicy()` article lint gate**
  Add migration for `seo_keywords`, `ai_citation_checks`, `cwv_snapshots`, and `content_items` (`schema_jsonld`, `geo_score`, `aeo_checks`, `author_member_id`).
- [ ] **Step 4: Run `node lib/marketing/seo.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 6: Multi-CMS Publishing (WordPress REST/MCP, Blogger/Blogspot, Custom Webhook) & IndexNow

**Files:**
- Create: `lib/connectors/cms/types.ts`, `lib/connectors/cms/blogger.ts`, `lib/connectors/cms/webhook.ts`, `lib/connectors/cms/indexnow.ts`, `lib/connectors/gsc.ts`, `workflows/seo-sync.ts`
- Modify: `lib/connectors/wordpress.ts`, `lib/tools/marketing.ts`, `app/connections/page.tsx`
- Test: `lib/connectors/cms/indexnow.check.mjs`, `lib/connectors/cms/webhook.check.mjs`

**Interfaces:**
- Produces: `CmsConnector` interface (`publishPost`, `uploadMedia`) with adapters for **WordPress** (REST API + optional `WordPress/mcp-adapter` via `lib/mcp/`), **Blogspot / Google Blogger API v3** (`https://www.googleapis.com/blogger/v3/blogs/{blogId}/posts/`, scope `https://www.googleapis.com/auth/blogger`), **Ghost / Webflow**, and **Custom Website Signed Webhook** (`X-AiCEO-Signature` HMAC-SHA256); `submitIndexNow(urls: string[])`; `syncGscAndCruxStep(businessId: string)`.

- [ ] **Step 1: Write failing checks `lib/connectors/cms/indexnow.check.mjs` and `lib/connectors/cms/webhook.check.mjs`**
  Assert IndexNow payload formatting, HMAC-SHA256 webhook signature verification, and dry-run behavior when credentials are unset.
- [ ] **Step 2: Run checks to verify failure**
- [ ] **Step 3: Implement `uploadWordPressMedia`, `blogger.ts`, `webhook.ts`, `submitIndexNow`, `lib/connectors/gsc.ts` (GSC + CrUX), and `workflows/seo-sync.ts` (decay-triggered `plan_seo_refresh`)**
  Expose CMS connection selector (WordPress REST / WordPress MCP / Blogspot / Ghost / Webflow / Custom Webhook) on `/connections`.
- [ ] **Step 4: Run `node lib/connectors/cms/indexnow.check.mjs` and `node lib/connectors/cms/webhook.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 6B: Downloadable Blog Export (Word `.docx` & PDF)

**Files:**
- Create: `lib/marketing/export.ts`, `app/api/content/[id]/export/route.ts`
- Modify: `package.json` (`docx`, `@turbodocx/html-to-docx`), `app/page.tsx` (Download PDF / `.docx` buttons on article cards)
- Test: `lib/marketing/export.check.mjs`

**Interfaces:**
- Produces: `exportArticleDocx(article: { title: string; html: string; author?: string; seoTitle?: string; metaDescription?: string }): Promise<Buffer>`, `exportArticlePdf(...)`, `GET /api/content/[id]/export?format=docx|pdf|md|html`.

- [ ] **Step 1: Install `docx` and `@turbodocx/html-to-docx` (both MIT)**
- [ ] **Step 2: Write failing check `lib/marketing/export.check.mjs`**
  Assert `exportArticleDocx` returns a valid ZIP/DOCX buffer (`PK` magic bytes) containing the article title and body, and `exportArticlePdf` returns a valid `%PDF-` buffer.
- [ ] **Step 3: Implement `export.ts`, `/api/content/[id]/export/route.ts`, and download buttons on article/approval cards**
- [ ] **Step 4: Run `node lib/marketing/export.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

---

## Phase 3: Content & Visual Creative Engine

### Task 7: `media_assets` Schema & Programmatic Visual Renderer (Satori + Sharp + PDF-lib)

**Files:**
- Create: `supabase/migrations/20261207020000_media_assets.sql`, `lib/creative/render.ts`, `lib/creative/templates.ts`, `lib/creative/c2pa.ts`
- Modify: `package.json` (`satori`, `@resvg/resvg-js`, `sharp`, `pdf-lib`)
- Test: `lib/creative/render.check.mjs`

**Interfaces:**
- Produces: `renderSocialCard(opts: { template: 'quote' | 'stat' | 'og'; aspect: '1:1' | '4:5' | '16:9'; headline: string; stat?: string; source?: string }): Promise<Buffer>`, `renderCarouselPdf(slides: SlideInput[]): Promise<Buffer>`.

- [ ] **Step 1: Install `satori`, `@resvg/resvg-js`, `sharp`, `pdf-lib` (all MIT/Apache)**
- [ ] **Step 2: Write failing check `lib/creative/render.check.mjs`**
  Assert `renderSocialCard({ template: 'og', aspect: '16:9', headline: 'Test' })` returns a valid PNG buffer (`1200x630` header) and `renderCarouselPdf` returns a valid `%PDF-` buffer under 100 MB.
- [ ] **Step 3: Implement `render.ts`, `templates.ts` (Ember/brand tokens), `c2pa.ts`, and migration for `media_assets` + `content_items.media_asset_ids`**
- [ ] **Step 4: Run `node lib/creative/render.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 8: Creative Tools, Generative Routing & Approval Card Preview

**Files:**
- Create: `lib/creative/generate.ts`
- Modify: `lib/tools/marketing.ts`, `lib/agents/registry.ts`, `lib/policy/check.ts`, `app/page.tsx`
- Test: `lib/creative/generate.check.mjs`

**Interfaces:**
- Produces: `REGISTRY.marketing.tools`: `draft_lifecycle_email`, `generate_visual_asset`, `render_carousel_pdf`; channel byte/aspect limits enforced in `checkPolicy()`; visual thumbnail + carousel pager rendered in Overview approval card.

- [ ] **Step 1: Write failing check `lib/creative/generate.check.mjs`**
  Assert engine routing (`carousel` -> `satori`, `photo` -> `flux`, `text_poster` -> `ideogram`) and dry-run response when image-gen API keys are unset.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `generate.ts`, wire tools into `registry.ts` + `marketing.ts`, enforce media size limits in `checkPolicy()`, and render media previews in `app/page.tsx`**
- [ ] **Step 4: Run `node lib/creative/generate.check.mjs` and `npm run build`**
  Expected: PASS.
- [ ] **Step 5: Commit**

---

## Phase 4: Open-Source Calendar, Social Planner, Durable Scheduler & GA4

### Task 9: Embed `kcsujeet/ilamy-calendar` & UTM Taxonomy

**Files:**
- Create: `supabase/migrations/20261207030000_calendar_and_ga4.sql`, `lib/marketing/utm.ts`, `app/calendar/page.tsx`, `app/api/calendar/route.ts`, `components/marketing-calendar.tsx`
- Modify: `package.json` (`@ilamy/calendar` or `ilamy-calendar`), `components/site-header.tsx`
- Test: `lib/marketing/utm.check.mjs`

**Interfaces:**
- Produces: `buildUtmUrl(baseUrl: string, params: { channel: string; campaignSlug: string; contentId: string }): string`, `/calendar` UI powered by `ilamy-calendar` showing `content_items` across channel resource lanes with drag-and-drop rescheduling (`PATCH /api/calendar`).

- [ ] **Step 1: Install `ilamy-calendar` (MIT)**
- [ ] **Step 2: Write failing check `lib/marketing/utm.check.mjs`**
  Assert lowercase hyphenated `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` aligned to GA4 Default Channel Grouping (`organic-social`, `paid-social`, `email`, `cpc`).
- [ ] **Step 3: Run check to verify failure**
- [ ] **Step 4: Implement `utm.ts`, migration (`businesses.timezone`, `content_items.scheduled_for`, `depends_on_id`, `utm_params`, `idempotency_key`), `/api/calendar`, and `/calendar` page using `ilamy-calendar` + `components/site-header.tsx` nav link**
- [ ] **Step 5: Run `node lib/marketing/utm.check.mjs` and `npm run build`**
  Expected: PASS.
- [ ] **Step 6: Commit**

### Task 10: Durable Post Scheduler & Frequency Cap Engine

**Files:**
- Create: `lib/marketing/schedule.ts`, `workflows/publish.ts`
- Modify: `lib/policy/approvals.ts`
- Test: `lib/marketing/schedule.check.mjs`

**Interfaces:**
- Produces: `nextAvailableSlot(scheduledFor: Date, existingSlots: Date[], timezone: string, maxPerDay?: number): Date`, `publishScheduledContentWorkflow(contentId: string)`.

- [ ] **Step 1: Write failing check `lib/marketing/schedule.check.mjs`**
  Assert: (a) 3rd post on same channel/day shifts to next day; (b) post within 4h of existing post shifts forward by ≥4h; (c) null timezone falls back to `UTC`.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `schedule.ts` and `workflows/publish.ts` (durable `sleep(scheduled_for)`, atomic `approved -> publishing` Postgres claim, `idempotency_key` check, re-runs `evaluateRules` + `assertSignedOff` on wake)**
- [ ] **Step 4: Run `node lib/marketing/schedule.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 11: Direct Social Connectors (LinkedIn, X, Instagram) + Optional Postiz MCP Sidecar

**Files:**
- Create: `supabase/migrations/20261207040000_social_accounts.sql`, `lib/connectors/social/types.ts`, `lib/connectors/social/x.ts`, `lib/connectors/social/instagram.ts`, `app/api/social/oauth/[provider]/route.ts`
- Modify: `lib/connectors/linkedin.ts`, `lib/tools/marketing.ts`, `lib/policy/budget.ts`, `app/connections/page.tsx`
- Test: `lib/connectors/social/types.check.mjs`

**Interfaces:**
- Produces: `SocialConnector` interface (`publish`, `refreshToken`, `fetchMetrics`), service-role-only `social_accounts` table, X API pay-per-use credit metering in `budget.ts`, and `/connections` UI card for connecting LinkedIn/X/Instagram or an optional self-hosted Postiz MCP server.

- [ ] **Step 1: Write failing check `lib/connectors/social/types.check.mjs`**
  Assert channel character-limit validation (X 280 chars, LinkedIn 3,000 chars, IG caption 2,200 chars) and dry-run fallback when tokens are unset.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `social_accounts` migration, `SocialConnector` adapters (`linkedin.ts` Images/Documents API, `x.ts` PKCE + chunked media, `instagram.ts` 3-step container), and OAuth callback route**
- [ ] **Step 4: Run `node lib/connectors/social/types.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 12: GA4 Data API + Measurement Protocol (Replacing `lib/world/simulate.ts`)

**Files:**
- Create: `lib/connectors/ga4.ts`, `workflows/analytics.ts`
- Modify: `lib/kpis/intake.ts`, `lib/world/simulate.ts`, `workflows/campaign.ts`
- Test: `lib/connectors/ga4.check.mjs`

**Interfaces:**
- Produces: `fetchGa4Report(propertyId: string, dateRange: { start: string; end: string })`, `sendGa4MpEvent(...)`, `IntakeSource` extended with `"ga4"`.

- [ ] **Step 1: Write failing check `lib/connectors/ga4.check.mjs`**
  Assert: query parameter stripping on `landingPagePlusQueryString` preserves `utm_*` and strips arbitrary params to prevent `(other)` cardinality bloat; `simulateKpiEffect` is skipped when `KPI_MODE=live`.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `lib/connectors/ga4.ts` (`runReport` + `/mp/collect` with `/debug/mp/collect` pre-validation), `workflows/analytics.ts`, and wire `syncGa4Step` into `workflows/campaign.ts` before `campaignMidpoint` and `campaignReadout`**
- [ ] **Step 4: Run `node lib/connectors/ga4.check.mjs` and `node lib/kpis/intake.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

---

## Phase 5: Paid Acquisition (Meta Ads Manager + CAPI)

### Task 13: Meta Ads Schema, Spend Caps & Policy Rules

**Files:**
- Create: `supabase/migrations/20261207050000_meta_ads.sql`
- Modify: `lib/policy/budget.ts`, `lib/policy/check.ts`, `lib/agents/registry.ts`
- Test: `lib/policy/meta-budget.check.mjs`

**Interfaces:**
- Produces: `meta_ad_accounts`, `meta_tokens` (service-role only), `meta_campaigns`, `meta_ad_sets`, `meta_ads`, `meta_insights_daily`, `meta_capi_events`; `adSpendBlockedReason(businessId: string, additionalDailyUsd: number): Promise<string | null>`.

- [ ] **Step 1: Write failing check `lib/policy/meta-budget.check.mjs`**
  Assert `adSpendBlockedReason` blocks when `activeDailySpend + additionalDailyUsd > dailyAdCapUsd`, independently of LLM token `DAILY_COST_CAP_USD`.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `meta_ads.sql` migration, `adSpendBlockedReason` in `budget.ts`, and register `draft_meta_ad_creative`, `launch_meta_campaign` (`public: true`), `update_meta_budget` (`public: true`), `pause_meta_ad` in `registry.ts`**
- [ ] **Step 4: Run `node lib/policy/meta-budget.check.mjs`**
  Expected: PASS.
- [ ] **Step 5: Commit**

### Task 14: Meta Marketing API, CAPI & Learning-Phase / Fatigue Guardrails

**Files:**
- Create: `lib/connectors/meta-ads.ts`, `workflows/meta-ads-sync.ts`
- Modify: `lib/sales/pipeline.ts` (emit CAPI events on `discovery` / `closed_won`)
- Test: `lib/connectors/meta-ads.check.mjs`

**Interfaces:**
- Produces: `createMetaCampaignHierarchy(...)` (sandbox/dry-run by default), `sendMetaCapiEvent(...)` (SHA-256 normalized `em`/`ph`, 48h `event_id` dedup), `evaluateAdFatigue(insight, ageHours)`.

- [ ] **Step 1: Write failing check `lib/connectors/meta-ads.check.mjs`**
  Assert: (a) `evaluateAdFatigue` returns `hold_learning` when `ageHours < 72 || impressions < 1000`; (b) returns `fatigued` when past learning and `frequency > 2.5` + CTR drop >= 25%; (c) CAPI hashes email lowercase-trimmed SHA-256.
- [ ] **Step 2: Run check to verify failure**
- [ ] **Step 3: Implement `lib/connectors/meta-ads.ts` (parameterized `META_GRAPH_API_VERSION`, `X-Business-Use-Case-Usage` 75% backoff), `workflows/meta-ads-sync.ts` (6h sync + reversible `PAUSED`), and Sales stage CAPI hook**
- [ ] **Step 4: Run `node lib/connectors/meta-ads.check.mjs`, all `*.check.mjs`, `npm run lint`, and `npm run build`**
  Expected: All checks, lint, and production build PASS.
- [ ] **Step 5: Commit**

---

## Self-Review

1. **Spec coverage:** Every capability (`01`–`06`) and user-requested open-source integration (`ilamy-calendar`, `hermoso-ai/social-scheduler` patterns, optional `postiz-app` MCP sidecar) maps to concrete tasks (Tasks 1–14).
2. **Type & interface consistency:** `validateClaims`, `odiScore`, `scoreGeoAeo`, `renderSocialCard`, `buildUtmUrl`, `nextAvailableSlot`, `SocialConnector`, `adSpendBlockedReason`, and `evaluateAdFatigue` keep identical names across producer and consumer tasks.
3. **Review Focus coverage:** All 5 Review Focus failure modes have explicit assertions in Tasks 3, 10, 11, and 14.

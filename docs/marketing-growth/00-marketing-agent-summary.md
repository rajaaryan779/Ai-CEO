# Autonomous AI Marketing & Growth Agent — Master Architecture & Summary

**Status:** Research & Architecture Specification, partly built (see §0)  
**Target System:** `Ai-CEO` (`f:\Ai-CEO`)  
**Last Updated:** 2026-12-11

---

## 0. Implementation Status (2026-12-11)

What exists in code today; everything else in this document is still a plan.

- **Department and bots:** `REGISTRY.marketing` (`lib/agents/registry.ts`, "Marketing Head") owns all marketing tools; six sub-bots in `lib/marketing/bots.ts` (`intel`, `seo`, `creative`, `scheduler`, `publisher`, `analytics`) each get a tool subset. `scheduler` and `analytics` have no tools yet. Per-bot settings (model, per-agent API key, tool permissions, spend cap, handoffs) live in `marketing_bot_configs` / `bot_secrets`. Full detail: [`docs/departments/marketing.md`](../departments/marketing.md) ("What is built today").
- **Intelligence (`01`), mostly built:** the Intelligence Bot (`intel`) has 17 tools, including the six planned here (`ingest_product_surface`, `monitor_competitors`, `mine_market_reviews`, `synthesize_market_gaps`, `propose_messaging_house`, `define_kpi_tree`) plus live search, crawling, competitor analysis, keyword, pricing, sitemap, news, community and hiring signals. Tables `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps`, `kpi_tree_nodes`, `intel_snapshots`. See [`docs/intelligence-bot.md`](../intelligence-bot.md).
- **Knowledge:** not the 1536-d hybrid RRF design in `01`. `document_chunks` now holds local 384-d embeddings plus a knowledge graph (`kg_entities`, `kg_relations`, `kg_mentions`) and a CAG pack, in three scopes (company, department, agent); the Marketing `knowledge_scope` switch is enforced. Retrieval feeds chat, delegated tasks and the CEO. See [`docs/knowledge-rag.md`](../knowledge-rag.md), [`docs/knowledge-ui.md`](../knowledge-ui.md).
- **SEO (`02`), partly built:** `draft_seo_article`, `plan_seo_refresh`, `publish_article` (WordPress, dry run until keys are set). None of the GEO/AEO lint, `llms.txt`, citation probes or GSC/CrUX sync.
- **Content (`03`), partly built:** template drafts (`draft_social_post`, `draft_newsletter`, `draft_press_release`, `draft_community_reply`) saved as `content_items`; the Claims Library check runs inside the publish gate (`validateClaims` in `checkPolicy`). No visual engine, `media_assets` or C2PA.
- **Campaigns (`04`), partly built:** `campaigns` with tier/segment/pillar, approval → objective + CEO plan, durable mid-point and readout (`workflows/campaign.ts`); `content_items.scheduled_for`, `utm_params`, `idempotency_key` columns exist. No publish scheduler, GA4 or frequency-cap enforcement (`channel_caps` is saved only); `lib/world/simulate.ts` still produces KPIs.
- **Meta Ads (`05`), partly built:** a read-only weekly report (`report_meta_ads`, [`docs/meta-ads-reporting.md`](../meta-ads-reporting.md)), tested with sample data only. Launching ads, spend caps and CAPI are not built.
- **Social & CMS (`06`), partly built:** `publish_social_post` (LinkedIn), `send_newsletter` (Resend), `reply_in_community` (dry run only), `publish_article` (WordPress); each publish tool reads env vars and runs as a dry run until they are set. The workspace **Connectors** tab saves and tests channel credentials in `department_connections` (WordPress, Blogspot, LinkedIn, X, Instagram, Facebook, Resend, GA4, GSC, Meta Ads), but the publish tools do not read them yet.
- **Flow:** CEO plans with a `bot_id` per marketing task; the bot reports to Marketing Head (`marketing_handoffs`) and Marketing Head to the CEO (`events.type = department_report_to_ceo`). Agent chat cannot run tools; **Delegate Task** creates and runs a task.

---

## 1. Purpose & Core Design Invariants

This document synthesizes six deep-dive specifications into a single end-to-end blueprint for upgrading `Ai-CEO`'s Marketing department from a simulated/template MVP into an **autonomous, closed-loop AI Marketing & Growth Agent**.

Every capability and integration below preserves `Ai-CEO`'s four non-negotiable invariants:
1. **Numbers come from code, not the model:** All KPIs, GA4 traffic, GSC rankings, Meta ROAS/CPA, and spend totals are computed deterministically in TypeScript/SQL and passed into prompts.
2. **Draft → Policy Gate → Human Approval → Publish:** No tool both writes and publishes. Every `public: true` or spend-bearing action requires a saved `content_items` draft, passes [`checkPolicy()`](file:///f:/Ai-CEO/lib/policy/check.ts) and [`assertSignedOff()`](file:///f:/Ai-CEO/lib/policy/expert-review.ts), and waits for founder approval when required.
3. **Claims Library grounding:** Customer-facing copy and visuals may only cite proof points registered in the Messaging House Claims Library (FTC substantiation compliance).
4. **Hard budget isolation:** LLM token spend (`DAILY_COST_CAP_USD`), metered API credits (e.g., X API), and paid media spend (Meta Ads) are tracked and capped separately.

---

## 2. Specification Index

| # | Document | Scope |
|---|---|---|
| 01 | [`01-product-market-intelligence.md`](file:///f:/Ai-CEO/docs/marketing-growth/01-product-market-intelligence.md) | Product ingestion, hybrid `pgvector` + `tsvector` RRF search, competitor/review monitoring, JTBD/ODI market gap scoring, Messaging House, Claims Library, and North-Star KPI trees |
| 02 | [`02-seo-geo-aeo-optimization.md`](file:///f:/Ai-CEO/docs/marketing-growth/02-seo-geo-aeo-optimization.md) | Full-stack SEO, GEO (Princeton empirical citation/stat/quote optimization + `llms.txt` + AI citation probing), AEO (answer capsules + Schema.org JSON-LD), GSC/CrUX sync, and decay refreshes |
| 03 | [`03-content-and-creative-engine.md`](file:///f:/Ai-CEO/docs/marketing-growth/03-content-and-creative-engine.md) | Grounded blog/newsletter/social/lifecycle copy, deterministic Claim Validator, programmatic visual engine (Satori + `@resvg/resvg-js` + Sharp + `pdf-lib`), generative image routing (Flux/Ideogram/GPT Image/Imagen), and C2PA provenance |
| 04 | [`04-campaign-management-and-analytics.md`](file:///f:/Ai-CEO/docs/marketing-growth/04-campaign-management-and-analytics.md) | Tier 1–3 campaign checklists, dependency-ordered calendars, strict UTM taxonomy, durable `sleep()` post scheduler with frequency caps, GA4 Data API + Measurement Protocol replacing `simulate.ts` |
| 05 | [`05-paid-acquisition-meta-ads.md`](file:///f:/Ai-CEO/docs/marketing-growth/05-paid-acquisition-meta-ads.md) | Meta Marketing API (`Campaign -> Ad Set -> Ad Creative -> Ad`), Conversions API (CAPI) 48h deduplication, `adSpendBlockedReason()`, learning-phase & creative-fatigue guards, reversible ad pausing |
| 06 | [`06-social-and-cms-publishing.md`](file:///f:/Ai-CEO/docs/marketing-growth/06-social-and-cms-publishing.md) | First-class OAuth `SocialConnector` (LinkedIn, X, Instagram), multi-CMS publishing pipeline (WordPress, Ghost, Webflow, Next.js MDX), and IndexNow instant indexing |

---

## 3. How Everything Works Together in Marketing

In a live operating cycle, the six subsystems form a **continuous closed loop** orchestrated by the AI CEO ([`ceo.ts`](file:///f:/Ai-CEO/lib/agents/ceo.ts)), durable Vercel Workflows (`workflows/`), and the Policy Engine ([`lib/policy/`](file:///f:/Ai-CEO/lib/policy)):

```mermaid
flowchart TD
    subgraph INTEL["1. Product & Market Intelligence (01)"]
        A1[Product Surface & Docs] --> A2[Hybrid RRF Knowledge + Claims Library]
        A3[Competitor & Review Monitors] --> A4[JTBD / ODI Market Gaps]
        A2 & A4 --> A5[Messaging House & KPI Tree]
    end

    subgraph PLAN["2. Strategy & Campaign Planning (02, 04)"]
        A5 --> B1[CEO planForObjective]
        B1 --> B2[Keyword Clusters & GEO/AEO Briefs]
        B1 --> B3[Tier 1-3 Campaign Brief + Calendar + UTMs]
    end

    subgraph CREATE["3. Content & Creative Engine (03)"]
        B2 & B3 --> C1[Grounded Drafts: Blog / Email / Social / Ad Creative]
        C1 --> C2[Visual Engine: Satori PDF Carousels / OG / Flux / Ideogram]
        C1 & C2 --> C3[Deterministic Lint: Claims + SEO/GEO/AEO + C2PA]
    end

    subgraph GATE["4. Governance & Approval Gate"]
        C3 --> D1[checkPolicy + assertSignedOff + Spend Caps]
        D1 -->|Needs Founder| D2[Overview Approval Inbox]
        D2 -->|Approved| D3[Durable Publish Queue sleep]
        D1 -->|Allow| D3
    end

    subgraph EXEC["5. Multi-Channel Execution (05, 06)"]
        D3 --> E1[CMS: WordPress / Ghost / Webflow / MDX + IndexNow]
        D3 --> E2[Social: LinkedIn / X / Instagram]
        D3 --> E3[Email: Resend + 10% Holdout]
        D3 --> E4[Paid: Meta Ads Manager]
    end

    subgraph MEASURE["6. Analytics & Learning Loop (04, 05, 02)"]
        E1 & E2 & E3 & E4 --> F1[GA4 Data API + Measurement Protocol]
        E1 --> F2[GSC + CrUX + AI Citation Probes]
        E4 --> F3[Meta Insights + CAPI CRM Feedback]
        F1 & F2 & F3 --> F4[kpi_snapshots + Campaign Midpoint/Readout]
        F4 -->|Evaluate & Distill| A5
        F2 -->|Traffic Decay| B2
        F3 -->|Creative Fatigue| C1
    end
```

### Step-by-Step Marketing Lifecycle

1. **Intelligence Grounds Strategy (`01`):**  
   Before any content or ad is planned, `ingest_product_surface`, `monitor_competitors`, and `mine_market_reviews` populate `document_chunks` (hybrid semantic + keyword search), `competitor_snapshots`, and `market_gaps` (ranked by Ulwick's ODI Opportunity Score). The founder approves the **Messaging House** (`documents` with `kind = 'messaging'`) and **Claims Library** (`claims_library`), ensuring every downstream agent knows *who* to target, *what* proof points are allowed, and *which* KPI tree nodes move the North Star.
2. **CEO & Campaign Planner Turn Strategy into a Sequenced Calendar (`02`, `04`):**  
   `planForObjective` reads the approved Messaging House, top ODI gaps, and KPI tree. Campaigns (`Tier 1–3`) generate dependency-linked `content_items`: a **Hero/Hub** SEO/GEO/AEO article is scheduled first; child **social carousels, X threads, newsletters, and Meta ad creatives** depend on the parent `published_url` and receive strict lowercase GA4-aligned **UTM parameters**.
3. **Content & Creative Engine Produces Publish-Ready Assets (`03`):**  
   Draft tools generate copy grounded in `claim_ids` and structured with GEO/AEO elements (40–60 word answer capsules, statistics, citations, Schema.org JSON-LD). The Creative Engine routes structured graphics (LinkedIn PDF carousels, quote/stat cards, `1200x630` OG images) to **Satori + `@resvg/resvg-js` + Sharp + `pdf-lib`** for pixel-accurate brand consistency, and routes photorealistic/editorial visuals to **Flux / Ideogram / GPT Image / Imagen** with C2PA AI-provenance metadata.
4. **Policy Engine & Publish Gate Protect the Brand and Budget (`03`, `05`, `06`):**  
   Every `public: true` or spend-bearing action passes `checkPolicy()`:
   - **Claims & Brand:** Blocks ungrounded numbers or `never_say` banned phrases.
   - **SEO/GEO/AEO Lint:** Blocks articles missing internal links, valid JSON-LD, named author, or minimum GEO score.
   - **Channel & Compliance:** Checks platform file-size/aspect-ratio limits, AI disclosure, and expert sign-off (for regulated businesses).
   - **Budget & Approval:** Checks `DAILY_COST_CAP_USD` (LLM), API credit caps, and `adSpendBlockedReason()` (Meta Ads), holding external publishes/launches in `needs_approval` for one-click founder sign-off with visual previews.
5. **Durable Scheduler & Multi-Channel Connectors Execute (`04`, `05`, `06`):**  
   Approved items enter `workflows/publish.ts`, which uses durable `sleep()` to respect IANA business timezones, per-channel daily frequency caps, and 4-hour spacing. Execution dispatches via:
   - **CMS (`06`):** WordPress REST API (with `featured_media` and Rank Math/Yoast meta), Ghost, Webflow, or Next.js MDX PRs, followed by **IndexNow** submission.
   - **Social (`06`):** First-class OAuth `SocialConnector` adapters for **LinkedIn** (text, images, PDF carousels), **X** (PKCE + metered posting), and **Instagram** (3-step media containers).
   - **Paid (`05`):** **Meta Ads Manager** (`Campaign -> Ad Set -> Ad Creative -> Ad`) defaulting to sandbox/dry-run until explicitly enabled, with automated **CAPI** server-side conversion events as Sales pipeline stages advance.
6. **Real Analytics Replace Simulation & Drive Self-Correction (`02`, `04`, `05`):**  
   `workflows/analytics.ts`, `workflows/seo-sync.ts`, and `workflows/meta-ads-sync.ts` ingest real **GA4** sessions/conversions, **GSC/CrUX** rankings, **AI citation probe** results, **Social** engagement, and **Meta Insights** into `kpi_snapshots` (gating `lib/world/simulate.ts` to demo-only mode). Automated watchers trigger:
   - `plan_seo_refresh` when GSC clicks/position decay.
   - `pause_meta_ad` + new creative briefs when Meta ad frequency/CTR signals creative fatigue (after the 72h / 1,000-impression learning phase).
   - `campaignMidpoint` / `campaignReadout` evaluations and distilled **Lessons** that improve the next CEO planning cycle.

---

## 4. Consolidated `Ai-CEO` Integration Blueprint

### A. Database Schema Additions (`supabase/migrations/`)

Status: the Intelligence row is built (with a 384-d local-embedding `document_chunks` and the knowledge-graph tables instead of 1536-d RRF), plus `content_items.scheduled_for` / `utm_params` / `idempotency_key`. Every other row is planned.

| Area | New Tables | Key Extensions to Existing Tables |
|---|---|---|
| **Intelligence (`01`)** | `document_chunks` (HNSW + GIN `tsvector`), `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps`, `kpi_tree_nodes` | `documents` versioning; `campaigns` segment/pillar linkage |
| **SEO / GEO / AEO (`02`)** | `seo_keywords`, `ai_citation_checks`, `cwv_snapshots` | `content_items`: `schema_jsonld`, `geo_score`, `aeo_checks`, `author_member_id`, `last_refreshed_at` |
| **Creative (`03`)** | `media_assets` (`engine`, `kind`, `aspect_ratio`, `storage_path`, `slide_paths`, `ai_generated`, `c2pa_manifest`, `cost_usd`) | `content_items`: `media_asset_ids`, `claim_ids`, `pillar`, `segment`, `ai_generated` |
| **Campaigns & GA4 (`04`)** | `ga4_connections` (or MCP/service-role), `campaign_metrics` | `businesses.timezone`; `contacts` `_ga` `client_id`/`session_id`; `content_items`: `campaign_id`, `content_role`, `depends_on_id`, `scheduled_for`, `utm_params`, `idempotency_key` |
| **Meta Ads (`05`)** | `meta_ad_accounts`, `meta_tokens` (service-role only), `meta_campaigns`, `meta_ad_sets`, `meta_ads`, `meta_insights_daily`, `meta_capi_events` | `content_items.kind = 'ad_creative'`; `budgets` separation for media spend |
| **Social & CMS (`06`)** | `social_accounts` (service-role only), `social_metrics` | `kpi_snapshots.source` extended (`ga4`, `gsc`, `meta_ads`, `social`) |

### B. `REGISTRY.marketing.tools` & Workflows Summary

Built tools are **bold**; the rest are planned.

- **Intelligence & Strategy:** **`ingest_product_surface`**, **`monitor_competitors`**, **`mine_market_reviews`**, **`synthesize_market_gaps`**, **`propose_messaging_house`**, **`define_kpi_tree`** (`workflows/intelligence.ts` exists), plus the built research tools listed in [`docs/intelligence-bot.md`](../intelligence-bot.md).
- **SEO / GEO / AEO:** `cluster_keywords`, **`draft_seo_article`**, **`plan_seo_refresh`**, `audit_technical_seo`, `generate_llms_txt`, `probe_ai_citations`, plus `public: true` **`publish_article`** & `publish_llms_txt` (`workflows/seo-sync.ts` not built). The built `expand_keywords` covers part of `cluster_keywords` (autocomplete universe, no volumes).
- **Content & Creative:** **`draft_social_post`**, **`draft_newsletter`**, **`draft_press_release`**, **`draft_community_reply`**, `draft_lifecycle_email`, `generate_visual_asset`, `render_carousel_pdf`.
- **Publishing & Scheduling:** `public: true` **`publish_social_post`**, **`send_newsletter`**, **`reply_in_community`** (`workflows/publish.ts`, `workflows/analytics.ts` not built).
- **Paid Acquisition (Meta):** `draft_meta_ad_creative`, `pause_meta_ad`, plus `public: true` / approval-gated `launch_meta_campaign`, `update_meta_budget` (`workflows/meta-ads-sync.ts` not built).

---

## 5. Recommended Phased Implementation Roadmap

Status: Phase 1 is done (knowledge store, Claims Library, Messaging House kind, Claim Validator in `checkPolicy()`). Phase 2 has only WordPress publishing. Phases 3-4 are not started beyond LinkedIn/Resend dry-run connectors and saved channel credentials.

1. **Phase 1 — Grounding & Strategy Foundation (`01`, `03`):**  
   Add `document_chunks` (hybrid RRF), `claims_library`, Messaging House schema, and deterministic Claim Validator in `checkPolicy()`. This eliminates hallucinated stats before scaling output.
2. **Phase 2 — Search Visibility, Creative Engine & CMS (`02`, `03`, `06`):**  
   Add SEO/GEO/AEO linting + JSON-LD + `/llms.txt`, Satori/Sharp/PDF-lib visual asset generation (`media_assets`), and upgrade WordPress + IndexNow publishing (with Ghost/Webflow/MDX adapters as needed).
3. **Phase 3 — Direct Social, Durable Scheduling & Real Analytics (`04`, `06`):**  
   Implement `SocialConnector` OAuth (LinkedIn, X, Instagram), `workflows/publish.ts` durable scheduler with frequency caps & UTMs, and **GA4 Data API + Measurement Protocol** ingestion to replace `lib/world/simulate.ts` for live businesses.
4. **Phase 4 — Paid Acquisition & Autonomous Optimization (`05`, `02`, `01`):**  
   Connect Meta Ads Manager (starting in sandbox mode with `adSpendBlockedReason()`), wire Sales stage transitions to Meta CAPI, and enable automated GSC decay refreshes, AI citation probing, and scheduled competitor/review intelligence.

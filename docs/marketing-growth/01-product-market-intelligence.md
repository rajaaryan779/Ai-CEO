# 01 — Product & Market Intelligence Specification

**Status:** Architectural Specification  
**Target System:** Ai-CEO (`f:\Ai-CEO`)  
**Scope:** Deep Product Understanding, Domain & Competitor Intelligence, JTBD/ODI Market Gap Mapping, and North-Star / Input KPI Architecture  

---

## Implementation Status (as of 2026-12-11)

This spec was written as a plan. Much of it is now built as the **Intelligence Bot** (`intel`), with 17 tools. `docs/intelligence-bot.md` is the authoritative reference for those tools (params, outputs, sources, limits). In short:

**Built**
- **Bot and tools:** the bot is defined in `lib/marketing/bots.ts` and its tools are registered in `REGISTRY.marketing.tools` (`lib/agents/registry.ts`). Operating instructions are in `lib/marketing/skills/intel.md`.
  - `lib/tools/intelligence.ts`: `analyze_competitors`, `monitor_competitors`, `mine_market_reviews`, `synthesize_market_gaps`, `propose_messaging_house`, `define_kpi_tree`, `web_search`, `crawl_website`, `deep_research`, `ingest_product_surface`.
  - `lib/tools/intelligence-signals.ts`: `expand_keywords`, `track_competitor_pricing`, `detect_site_changes`, `content_gap_analysis`, `monitor_news_and_mentions`, `listen_community`, `hiring_signals`.
- **Engines (`lib/intelligence/`):** the robots- and sitemap-aware crawler (`crawler.ts`, `robots.ts`, `html-extract.ts`, `tech-detect.ts`, `url-safety.ts`) and the web-search chain (`web-search.ts`, which tries OpenSERP → SearXNG → Serper → Brave → Tavily → keyless HTML engines → Claude CLI WebSearch → DuckDuckGo Instant Answer/Wikipedia). Also:
  - competitor analysis and reports: `competitor-analysis.ts`, `competitor-report.ts`, `competitors.ts`, `deliverables.ts` (md/html/doc/json files under `.local-data/deliverables/`);
  - ODI scoring: `odi.ts`;
  - signal parsers: `keywords.ts`, `pricing.ts`, `site-changes.ts`, `news.ts`, `community.ts`, `hiring.ts`, `signals-fetch.ts`.
- **Schema:**
  - `supabase/migrations/20261207000000_marketing_intelligence.sql` creates `document_chunks` (pgvector + tsvector), the `search_documents_hybrid` RRF (k=60) RPC, `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps` and `kpi_tree_nodes`, and adds `documents.version` / `approved_at`.
  - `20261213000000_competitors_domain.sql` makes `competitors.domain` the per-business upsert key.
  - `20261214010000_intel_signals.sql` creates `intel_snapshots`.
  - The knowledge graph / RAG tables come from `20261214000000_knowledge_graph_rag.sql` (see `docs/knowledge-rag.md`).
- **Grounding the CEO:** `intelligenceBrief` (`lib/knowledge/search.ts`) feeds the top 3 open `market_gaps` and up to 5 active claims into `planForObjective` (`lib/agents/ceo.ts`). `searchHybridKnowledge` calls `search_documents_hybrid` and falls back to `search_documents`.
- **Claims gate:** `checkPolicy` (`lib/policy/check.ts`) denies a public tool when the business has claims and the draft contains ungrounded or expired claims (`validateClaims`, `lib/marketing/claims.ts`). Claims are listed and edited through `app/api/marketing/claims/route.ts`.
- **Workflow:** `workflows/intelligence.ts` has only a stub, `refreshIntelligenceWorkflow`, which counts snapshots and logs an `intelligence_refresh` event.

**Differs from this plan**
- **No paid crawl or SERP connectors.** There is no Firecrawl, DataForSEO or SerpApi connector (`lib/connectors/firecrawl.ts` and `serp.ts` do not exist). Crawling and search use the in-house crawler and the free/optional-key search chain.
- **Simpler tables than §4.1.**
  - `claims_library` is `(claim_text, metric_value, source_ref, status active|retired, expires_at)`, with no may_say/never_say split or `evidence_type`.
  - `competitor_snapshots` is `(competitor_id, url, content_hash, summary)`, with no `snapshot_type` or `structured_data`.
  - `market_gaps` is `(job_statement, segment, importance, satisfaction, opportunity_score, search_keyword, status open|targeted|dismissed)`, and the score is computed in code, not a generated column.
  - `kpi_tree_nodes` is `(parent_id, name, metric, driver_type, target_value)`.
- **Simpler review mining.** `mine_market_reviews` collects review-site search evidence and logs themes as an event. It does no ABSA scoring and writes no `competitor_review_themes` table.

**Not built yet**
- Tables: `competitor_serp_share` (SoV) and `competitor_review_themes`.
- Product surface: structured ICP / pricing extraction and the profile-drift check in `ingest_product_surface`, which today indexes a summary plus an optional crawl.
- Policy: the never-say → `banned_phrases` sync, the `require_approval` seeds for `propose_messaging_house` / `define_kpi_tree` (today a tool needs approval only if the bot's `approval_tools` names it or a user rule requires it), and `api_spend` events.
- Prompting: binding `predicted_effect.metric` to `kpi_tree_nodes`.
- Workflows: the weekly and monthly ones in §4.5.
- UI: Messaging House diff and KPI tree editor.

---

## 1. Executive Overview & Empirical Benchmarks

In Ai-CEO, **Marketing** is the strategy and voice layer (`docs/departments/marketing.md` §1), while the **CEO** (`lib/agents/ceo.ts`) decomposes founder objectives into concrete department tasks via `planForObjective`. When this spec was written, agents relied on a flat `businesses.profile` JSON object (`lib/company/profile.ts`) and keyword-only Postgres full-text search (`search_documents` in `supabase/migrations/20261124080000_knowledge.sql`). Without structured, continuously refreshed **Product & Market Intelligence**, plans risk generic positioning, unsubstantiated claims, and blind spots against competitors.

### Industry Benchmarks & Empirical Grounding (2024–2026)

| Domain | Empirical Benchmark / Finding | Architectural Implication for Ai-CEO | Source |
|---|---|---|---|
| **Competitive Frequency & Preparedness** | Sellers face direct competitors in **65%–68% of all deals**, yet **44%** lack visibility into which competitors are in CRM deals and rate their preparedness **3.8 / 10**. Pairing competitive intelligence (CI) with win-loss loops yields **80%+ lifts in sales effectiveness**. | Automated competitor monitoring must feed directly into Sales battlecards, `update_deal_stage` lost-reason tracking, and `planForObjective`. | [Crayon State of CI](https://www.crayon.co/blog/product-marketing-growth-marketing) / [Klue Win-Loss](https://klue.com) |
| **B2B Buyer Self-Service & Messaging** | B2B buyers spend **60%+** of their evaluation cycle digitally before talking to sales (Gartner). Over **30%** of GTM decisions rely on gut feel, and **60%+** of B2B marketers struggle to differentiate messaging (Wynter). | Messaging must be tested and structured sequentially across Wynter's 4 layers: **Clarity → Relevance → Value → Differentiation**. | [Gartner](https://www.gartner.com) / [Wynter B2B Message Testing](https://wynter.com) |
| **RAG Grounding & Hybrid Search** | Pure vector search misses exact SKUs, pricing tiers, and error codes ("semantic bleed"). Combining `pgvector` + `tsvector` via **Reciprocal Rank Fusion (RRF, $k=60$)** improves **Context Recall from ~60% to ~84%+** at **<10ms** query latency inside Postgres. | Upgrade `search_documents` to hybrid RRF over `document_chunks` so `planForObjective` and customer-facing drafts stay grounded in exact facts. | [PostgreSQL Hybrid Search Benchmarks](https://www.tigerdata.com) / [pgvector RRF](https://www.pgedge.com) |
| **Advertising Substantiation** | FTC requires proof **before** an ad or claim runs; endorsements must reflect typical results; Google rewards named authors and AI-use disclosure on YMYL/expert content. | Every numeric or comparative claim must live in a **Claims Library** with an evidence URL/KPI/doc; `checkPolicy` blocks unlisted claims before founder review. | [FTC Advertising FAQs](https://www.ftc.gov/business-guidance/resources/advertising-faqs-guide-small-business) / [Google Helpful Content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) |
| **North-Star & SaaS KPI Trees** | Amplitude's North Star Framework pairs 1 output NSM with **3–5 input levers** (Breadth, Depth, Frequency, Quality). Median PLG activation is **20–30%** (top quartile **>40–50%**); Day-90 retention median is **2.5–5%** (top decile **15.6%**); healthy NRR is **>100%–120%**. | Replace ad-hoc `north_star_metric` strings with a structured KPI tree (`kpi_tree_nodes`) linked to `kpi_snapshots` and CEO task `predicted_effect`. | [Amplitude North Star Playbook](https://amplitude.com) / [B2B SaaS Benchmarks](https://scilla.studio) |
| **Web & SERP Intelligence APIs** | **Firecrawl** converts JS-heavy sites to LLM-ready Markdown (1 credit/page; 5 credits with JSON extraction; 2–100 concurrent browsers). **DataForSEO** async SERP queue costs **~$0.60 / 1,000 SERPs** (5–45 min); **SerpApi** provides synchronous real-time SERPs (~$25/mo starter, hourly rate caps). | Use Firecrawl for competitor site/pricing diffs, DataForSEO Standard Queue for bulk SERP share tracking, and SerpApi for on-demand live SERP checks. | [Firecrawl](https://www.firecrawl.dev) / [DataForSEO](https://dataforseo.com) / [SerpApi](https://serpapi.com) |

---

## 2. Target Architecture & End-to-End Pipeline

### 2.1 High-Level Intelligence Pipeline

```mermaid
flowchart TD
    subgraph Sources["1. External & Internal Data Sources"]
        S1["Company Website & Repo Docs (profile.website)"]
        S2["Competitor Sites & Pricing Pages (Firecrawl)"]
        S3["SERP Results & Keyword Share (DataForSEO / SerpApi)"]
        S4["G2 / Capterra / Community Reviews (Compliant APIs)"]
        S5["Internal CRM & KPIs (deals, kpi_snapshots, lessons)"]
    end

    subgraph Ingestion["2. Ingestion & Hybrid Grounding (Postgres)"]
        I1["Chunker & Metadata Extractor"]
        I2["pgvector Embeddings + tsvector GIN"]
        I3["Hybrid RRF Search RPC (k=60)"]
    end

    subgraph Synthesis["3. Intelligence Synthesis Engines"]
        E1["Product Surface Parser (ICPs, Pricing, Value Props)"]
        E2["Competitor Diff & SERP Share Analyzer"]
        E3["Review ABSA & Switch-Signal Scorer"]
        E4["JTBD / ODI Opportunity & Wedge Matrix"]
        E5["North-Star & Input KPI Tree Builder"]
    end

    subgraph Governance["4. Strategy Artifacts & Policy Gate"]
        G1["Messaging House (documents: kind='messaging')"]
        G2["Claims Library (May Say + Evidence / Never Say)"]
        G3["Policy Engine (lib/policy/check.ts + banned_phrases)"]
        G4["Founder Approval Queue"]
    end

    subgraph Execution["5. Downstream Ai-CEO Execution"]
        X1["CEO planForObjective (lib/agents/ceo.ts)"]
        X2["Marketing & Sales Prompts (voiceDocs + REGISTRY)"]
        X3["Campaign Briefs & Battlecards"]
    end

    S1 & S2 & S3 & S4 & S5 --> I1 --> I2 --> I3
    I3 --> E1 & E2 & E3
    E1 & E2 & E3 --> E4
    E1 & S5 --> E5
    E1 & E4 --> G1
    E1 & E2 --> G2
    G1 & G2 --> G4
    G2 --> G3
    G4 --> X1 & X2
    E4 & E5 --> X1
    X1 --> X2 --> X3
```

### 2.2 Sequence: Scheduled Intelligence Refresh to `planForObjective`

```mermaid
sequenceDiagram
    autonumber
    participant WF as "Durable Workflow (workflows/intelligence.ts)"
    participant CON as "Connectors (Firecrawl / DataForSEO)"
    participant DB as "Supabase (pgvector + tables)"
    participant POL as "Policy Engine (checkPolicy)"
    participant FND as "Founder (Overview UI)"
    participant CEO as "CEO (planForObjective)"

    WF->>CON: Fetch competitor pricing & SERP share (dry-run if no keys)
    CON-->>WF: Markdown diffs + SERP rank matrix
    WF->>DB: Store competitor_snapshots & market_gaps (ODI scores)
    WF->>DB: Propose updated Messaging House & Claims Library draft
    WF->>POL: Check propose_messaging_house (scope: require_approval)
    POL-->>FND: Surface diff + evidence in Approval Queue
    FND->>DB: Approve Messaging House v(N+1) & sync banned_phrases
    Note over CEO,DB: Next Objective Submitted
    CEO->>DB: Query search_documents_hybrid + top market_gaps + kpi_tree_nodes
    CEO->>CEO: Generate grounded PlanSchema (1-5 tasks targeting wedges & input KPIs)
```

---

## 3. Detailed Design by Sub-Capability

### 3.1 Deep Product Understanding

**Goal:** Transform unstructured product surfaces (`profile.website`, product docs, pricing pages, repositories) into structured, versioned strategy artifacts that eliminate generic agent output.

1. **Product Surface Ingestion (`ingest_product_surface`)**:
   - Crawls `profile.website` (respecting `robots.txt`, max depth 3, max 50 pages via Firecrawl) and reads internal `documents` (`sop`, `playbook`, `faq`, `pricing`).
   - Extracts structured JSON validated by Zod:
     - **ICPs (1–4 segments):** Firmographics, buying triggers, current alternatives, primary objections, and explicit disqualifiers.
     - **Value Propositions:** Mapped to Wynter's 4-layer hierarchy (*Clarity → Relevance → Value → Differentiation*).
     - **Pricing & Packaging:** Tiers, billing cadence, free-trial/freemium mechanics, and enterprise gating.
   - **Auto-Sync Check:** Compares extracted pricing/product facts against `businesses.profile` (`lib/company/profile.ts`) and flags contradictions (e.g., profile says "$99/mo" while website says "$149/mo") as a `warning` finding in the Chief of Staff / Marketing weekly review (`docs/departments/marketing.md` §1).

2. **Messaging House (`documents` where `kind = 'messaging'`)**:
   - Extends the template in `lib/knowledge/kinds.ts` (`MESSAGING_TEMPLATE`) with machine-readable sections:
     1. **Core Message** (1 sentence).
     2. **Segments / ICPs** (1–4 structured blocks).
     3. **Positioning** (Category, Target, Main Benefit, Competitive Alternative, Why We Win).
     4. **3 Pillars**, each with 2–4 proof points linked to a `claims_library.id`.
     5. **Words We Use / Never Say** (feeds `brand` voice and `policies.limits.banned_phrases`).
     6. **Launch Tiers (1–3)** checklist (`docs/departments/marketing.md` §4).

3. **Claims Library (`claims_library` table)**:
   - Separates **"May Say"** claims (each requiring `evidence_type`: `'kpi' | 'document' | 'url' | 'customer_quote'`, `evidence_ref`, `verified_at`, and `expires_at`) from **"Never Say"** phrases.
   - Prevents FTC substantiation violations and hallucinated metrics: any numeric claim in `content_items` that does not match an active `claims_library` row is flagged by `checkPolicy` (`lib/policy/check.ts`).

---

### 3.2 Domain Research & Competitor Analysis

**Goal:** Replace static `profile.competitors` text with continuous, diff-driven monitoring across positioning, pricing, content, SERP share, and buyer reviews.

| Monitoring Axis | Methodology & Tooling | Cadence | Output Artifact |
|---|---|---|---|
| **Positioning & Pricing Diffs** | **Firecrawl** scrapes competitor home, `/pricing`, `/features`, and `/changelog` pages to Markdown. SHA-256 `content_hash` comparison triggers LLM structured diff only when text changes. | Weekly | `competitor_snapshots` (`diff_summary`, `pricing_json`, `positioning_angle`) |
| **SERP Share & Keyword Wedges** | **DataForSEO Standard Queue** (~$0.60/1,000 SERPs) tracks target buying keywords (`profile` + `documents`). Computes **Share of Voice (SoV)** by weighting rank position CTR curves against search volume. **SerpApi** reserved for synchronous ad-hoc checks. | Weekly | `competitor_serp_share` (`keyword`, `domain`, `rank`, `serp_features`, `est_traffic_share`) |
| **Content & Launch Cadence** | RSS/sitemap polling + Firecrawl blog index parsing to classify competitor content into Hero / Hub / Help (`docs/departments/marketing.md` §2). | Bi-weekly | `competitor_snapshots.content_velocity` |
| **Review Mining (ABSA)** | Compliant ingestion from G2/Capterra (official Buyer Intent / syndication APIs or compliant scraping APIs with PII stripped). **Aspect-Based Sentiment Analysis (ABSA)** scores 5 B2B aspects: *Pricing, Support/Onboarding, Reliability/Performance, Integrations/API, UI/UX*. | Monthly | `competitor_review_themes` (`aspect`, `sentiment_score`, `mention_count`, `switch_signal_score`, `anonymized_quote`) |

> **As built:** positioning diffs come from `monitor_competitors` (headings) and `track_competitor_pricing` (plan prices and Wayback history). Content cadence comes from `detect_site_changes` (sitemap diffs) and `content_gap_analysis`. SERP evidence comes from `analyze_competitors`, which classifies page types and SERP consensus but has no SoV or search volumes. Review signals come from `mine_market_reviews` (search evidence only, no ABSA). Additional signals not in this table are `monitor_news_and_mentions`, `listen_community` and `hiring_signals`.

**Switch-Signal Scoring (1–5):** Reviews mentioning migration intent (*"looking to switch"*, *"priced out"*, *"support ghosted"*) receive a high switch-signal score and feed Sales battlecards (`draft_sales_asset`) and Marketing comparison pages.

---

### 3.3 Market Gap Identification & Use-Case Mapping

**Goal:** Synthesize internal capabilities + competitor weaknesses into quantified **market wedges** using **Jobs-to-be-Done (JTBD)** and **Outcome-Driven Innovation (ODI)**.

1. **JTBD & ODI Opportunity Scoring**:
   - Every buyer job is decomposed into desired outcome statements (e.g., *"Minimize the time required to..."*, *"Reduce the likelihood of..."*).
   - Scored using Anthony Ulwick's ODI Opportunity Formula (normalized 0–20):
     $$\text{Opportunity Score} = \text{Importance} + \max(\text{Importance} - \text{Satisfaction}, 0)$$
   - *Importance* (0–10) is derived from keyword search demand, sales discovery call frequency (`deals`/`events`), and review mention volume.
   - *Satisfaction* (0–10) is derived from competitor ABSA sentiment scores and current alternative friction.
   - Outcomes with **Opportunity Score ≥ 12** are classified as **Underserved Wedges**.

2. **Buyer Persona-to-Use-Case Matrix**:
   - Maps each ICP segment (e.g., *Technical Founder*, *VP of Operations*, *Agency Lead*) against core use cases, capturing:
     - **Trigger Event** (what makes them buy now)
     - **Current Alternative** (spreadsheet, legacy vendor, agency)
     - **Underserved ODI Outcome**
     - **Winning Proof Point** (`claims_library.id`)
     - **Primary Search Wedge** (high-intent, low-SERP-difficulty keyword)

3. **Wedge Prioritization**:
   - Combines **Search Wedge** (keyword volume × low competitor SoV) + **Feature Wedge** (high competitor negative ABSA + product capability present) to output ranked `market_gaps` rows that `planForObjective` can turn directly into SEO (`draft_seo_article`), Campaign (`draft_campaign_brief`), or Sales (`draft_sales_asset`) tasks.

---

### 3.4 Product Vision, Goals & Measurable North-Star / Input KPIs

**Goal:** Operationalize `profile.north_star_metric` (`lib/company/profile.ts`) into an Amplitude-style **North-Star & Input KPI Tree** so every CEO plan and task `predicted_effect` (`lib/agents/schemas.ts`) targets a real causal lever.

```text
[NORTH-STAR METRIC] (Value + Leading Indicator of Revenue + Controllable)
  e.g., Weekly Active Accounts Completing Core Value Action (or Qualified Pipeline $)
   ├─► Breadth (Acquisition & Activation): % of new signups/leads reaching "Aha!" in <7 days
   ├─► Depth (Feature & Message Fit): Target-segment lead-to-customer conversion rate
   ├─► Frequency (Habit / Engagement): Weekly active sessions or repeat usage per account
   └─► Quality / Efficiency: CAC payback months, NRR (%), and Publish Gate pass rate
```

- Each node in `kpi_tree_nodes` stores: `metric_key`, `driver_type` (`north_star | breadth | depth | frequency | quality`), `parent_metric`, `target_value`, `benchmark_p50`, `benchmark_p90`, and `owner_department`.
- `planForObjective` receives the current tree + latest `kpi_snapshots` deltas, forcing `PlanSchema.tasks[].predicted_effect.metric` to reference valid `kpi_tree_nodes` rather than arbitrary metric names.

---

## 4. How to Add This to Ai-CEO (Exact Integration Points)

### 4.1 Postgres Schema Extensions (`supabase/migrations/`)

> **Built differently:** the tables below shipped, in simpler form, in `20261207000000_marketing_intelligence.sql` (see Implementation Status). The column lists here are the original design.

Create a new migration (e.g., `20261201000000_product_market_intelligence.sql`):

1. **Hybrid Search (`pgvector` + `tsvector` RRF)**:
   - `CREATE EXTENSION IF NOT EXISTS vector;`
   - `document_chunks`: `(id uuid pk, business_id uuid fk, document_id uuid fk on delete cascade, chunk_index int, content text, metadata jsonb, embedding vector(1536), fts tsvector generated always as (to_tsvector('english', content)) stored, created_at timestamptz)`
   - Indexes: `USING gin (fts)` and `USING hnsw (embedding vector_cosine_ops)`, plus `(business_id, document_id)`.
   - RPC `search_documents_hybrid(p_business_id uuid, p_query text, p_embedding vector(1536), p_limit int default 5)` implementing RRF ($k=60$) with `business_id` filtering inside **both** CTEs for strict tenant isolation.
2. **Documents & Campaigns Versioning**:
   - `documents`: add `version int not null default 1`, `approved_at timestamptz`, `approved_by uuid`, `source_url text`, `content_hash text`.
   - `campaigns`: add `tier smallint check (tier between 1 and 3)`, `segment text`, `pillar text`, `no_result_value numeric`, `owner_department text`.
3. **Claims Library (`claims_library`)**:
   - `(id uuid pk, business_id uuid fk, kind text check (kind in ('may_say', 'never_say')), claim_text text not null, evidence_type text check (evidence_type in ('kpi', 'document', 'url', 'customer_quote')), evidence_ref text, segment text, pillar text, status text default 'active' check (status in ('draft', 'active', 'retired')), verified_at timestamptz, expires_at timestamptz, created_at timestamptz)`
4. **Competitor Intelligence (`competitors` & `competitor_snapshots`)**:
   - `competitors`: `(id uuid pk, business_id uuid fk, name text not null, domain text not null, pricing_url text, changelog_url text, tier text check (tier in ('direct', 'indirect', 'substitute')), active boolean default true)`
   - `competitor_snapshots`: `(id uuid pk, business_id uuid fk, competitor_id uuid fk, snapshot_type text check (snapshot_type in ('positioning', 'pricing', 'serp', 'reviews')), content_hash text, summary text, structured_data jsonb, captured_at timestamptz default now())`
5. **Market Gaps (`market_gaps`)**:
   - `(id uuid pk, business_id uuid fk, persona text, job_to_be_done text, desired_outcome text, importance numeric(3,1), satisfaction numeric(3,1), opportunity_score numeric(4,1) generated always as (importance + greatest(importance - satisfaction, 0)) stored, wedge_type text check (wedge_type in ('search', 'feature', 'pricing', 'positioning')), target_keyword text, evidence jsonb, status text default 'open' check (status in ('open', 'targeted', 'saturated')), updated_at timestamptz default now())`
6. **KPI Tree (`kpi_tree_nodes`)**:
   - `(id uuid pk, business_id uuid fk, metric_key text not null, label text not null, driver_type text check (driver_type in ('north_star', 'breadth', 'depth', 'frequency', 'quality')), parent_id uuid references kpi_tree_nodes(id), owner_department text, target_value numeric, benchmark_p50 numeric, benchmark_p90 numeric, unique (business_id, metric_key))`

### 4.2 `REGISTRY` Tools (`lib/agents/registry.ts`), as built

The intelligence tools live in `REGISTRY.marketing.tools`, not in a separate department. All of them are non-public. None needs approval by default: a tool is held for approval only when the bot's `approval_tools` names it or a user rule requires it. The six tools this plan proposed now have these signatures (the other 11 are in `docs/intelligence-bot.md`):

| Tool Name | Params (as registered) | What It Does Today |
|---|---|---|
| `ingest_product_surface` | `{url?, summary, title?}` | Indexes product facts (optionally from a crawl of `url`) as a `sop` document with knowledge chunks. |
| `monitor_competitors` | `{}` for all tracked, or `{name, domain, url?, summary?}` | Re-reads a competitor page and reports headings added or removed since the last `competitor_snapshots` row. |
| `mine_market_reviews` | `{competitor_name, themes?}` | Searches G2 / Capterra / Trustpilot / Clutch evidence and logs a `market_reviews_mined` event. |
| `synthesize_market_gaps` | `{}` or `{gaps: [{job_statement, segment, importance, satisfaction, search_keyword?}]}` | ODI-scores the gaps into `market_gaps`. With `{}`, the model drafts the gaps from saved research. |
| `propose_messaging_house` | `{}` or `{title, body, claims?: [{claim_text, metric_value?, source_ref}]}` | Saves a versioned `messaging` document and `claims_library` rows. |
| `define_kpi_tree` | `{nodes: [{name, metric, driver_type, target_value?}]}` | Saves `kpi_tree_nodes`. |

### 4.3 Feeding `planForObjective` & Messaging House

- **`lib/knowledge/search.ts`**:
  - Add `searchHybrid(businessId, query, limit = 5)` calling `search_documents_hybrid` (with fallback to `search_documents` if embeddings are unavailable).
  - Update `voiceDocs(businessId)` so it returns the latest **approved** `messaging` document (`approved_at IS NOT NULL`), up to 2 `brand` guides, and active `claims_library` (`may_say` + `never_say`) summary.
- **`lib/agents/ceo.ts` (`planForObjective`)**:
  - Inject 3 new context blocks into `generateJson(PlanSchema, ...)`:
    1. **Top 3–5 Open Market Gaps** (`market_gaps` ordered by `opportunity_score desc`).
    2. **Recent Competitor Shifts** (last 14 days of `competitor_snapshots` with non-empty `diff_summary`).
    3. **KPI Tree** (`kpi_tree_nodes` joined with latest `kpi_snapshots` values), instructing the CEO to bind every task's `predicted_effect.metric` to a tree node.

### 4.4 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`)

- **Auto-Sync Banned Phrases (`lib/policy/rules.ts`)**: When a `claims_library` row with `kind = 'never_say'` is approved, sync it into the business's `policies` row (`limits.banned_phrases`).
- **FTC Claim Substantiation (`lib/policy/check.ts`)**: Extend `checkPolicy` for `isPublic` tools: extract numeric/superlative assertions from `content_items.body` and verify they either match an active `claims_library` (`may_say`) entry or carry an inline source URL; otherwise `deny` with `"unsubstantiated claim: add evidence to claims_library"`.
- **Approval Gate (`lib/policy/scopes.ts`)**: Seed `policies` rules `tool:propose_messaging_house -> require_approval` and `tool:define_kpi_tree -> require_approval` so strategy mutations always pass through the Overview approval queue.
- **External API Spend Cap (`lib/policy/budget.ts`)**: Track Firecrawl/DataForSEO/SerpApi credit costs in `events` (`type = 'api_spend'`) alongside `llm_call` so `spendBlockedReason` caps both LLM and data-enrichment spend.

### 4.5 Durable Workflows (`workflows/`)

*(Planned. `workflows/intelligence.ts` exists, but holds only the `refreshIntelligenceWorkflow` stub.)*

Extend `workflows/intelligence.ts` using `"use workflow"` and `"use step"` (matching `workflows/task-run.ts`):
- `weeklyCompetitorWatchWorkflow(businessId)`: Runs `monitor_competitors` -> checks for pricing/positioning diffs -> logs `competitor_alert` event if significant -> notifies Marketing lead.
- `monthlyGapAndMessagingWorkflow(businessId)`: Runs `mine_market_reviews` -> `synthesize_market_gaps` -> checks if `messaging` doc is >90 days old or contradicts `profile` -> triggers `propose_messaging_house` if stale.

### 4.6 Connectors & UI Pages

- **Connectors (`lib/connectors/`)** *(planned, not built; the in-house crawler and search chain in `lib/intelligence/` are used instead)*:
  - `lib/connectors/firecrawl.ts`: Wraps Firecrawl `/v1/scrape` & `/v1/crawl`; **dry-run mode** when `FIRECRAWL_API_KEY` is unset (matching `linkedin.ts` and `email.ts`).
  - `lib/connectors/serp.ts`: Wraps DataForSEO SERP Standard Queue (bulk) and SerpApi (live); dry-run mode when keys are unset.
  - **MCP (`lib/mcp/`)**: Support optional OAuth/API-key MCP servers for GitHub (repo docs), Notion (product specs), and G2 Buyer Intent.
- **UI Pages (`app/`)**:
  - `/knowledge`: Add **Messaging House** version viewer/diff, **Claims Library** tab ("May say" with evidence badges + "Never say"), and Hybrid Search preview.
  - `/company`: Add **"Ingest Product Surface"** action button and interactive **North-Star & Input KPI Tree** editor.
  - `/` (Overview) & `/campaigns`: Surface **Competitor Alerts**, **Top ODI Market Gaps** (one-click "Create Objective / Campaign"), and **Messaging House Approval Cards**.

---

## 5. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Guardrail & Mitigation |
|---|---|
| **WAF / `robots.txt` / ToS Blocks (G2, Capterra)** | Never bypass CAPTCHAs, Cloudflare/DataDome challenges, or scrape disallowed paths. Use official G2/Capterra APIs, Firecrawl compliant endpoints, or manual CSV/JSON upload via `/data`. |
| **GDPR / Reviewer PII Leakage** | Strip reviewer names, profile URLs, and employer identifiers before storing `competitor_review_themes` or passing text to `claude -p`. |
| **FTC Unsubstantiated Claims & Disparagement** | `claims_library` requires `evidence_ref` + `expires_at`; `checkPolicy` blocks unverified numbers and competitor-disparagement phrases before founder approval. |
| **Stale Messaging House (>90 days) or Profile Drift** | Automated drift check compares `profile.pricing` / `profile.product` hashes against `messaging` doc; triggers escalation pitch (`docs/departments/marketing.md` §1) when stale. |
| **RAG Semantic Bleed / Cross-Tenant Leak** | Hybrid RRF (`k=60`) enforces `business_id = p_business_id` inside both lexical and vector CTEs; numeric pricing queries prioritize exact `tsvector` + `claims_library` lookups. |
| **Enrichment API Cost Runaway** | Enforce per-run page caps (max 50 pages/crawl), `content_hash` skip-unchanged logic, DataForSEO async queue ($0.60/1k), and `spendBlockedReason` daily caps. |

---

## 6. Phased Implementation Roadmap (MVP → Production)

> **Progress:** Phase 1 is partly done: the tables, the hybrid RPC and the claims gate exist, but banned-phrase sync does not. Phase 2 is partly done: the `ingest_product_surface` and `define_kpi_tree` tools and the `kpi_tree_nodes` table exist, but Firecrawl and the `/company` KPI UI do not. Phase 3 is done without paid connectors (`monitor_competitors`, `analyze_competitors`, the signal tools); there is no `competitor_alert` event or weekly workflow. Phase 4 is partly done: `market_gaps`, `synthesize_market_gaps` and the gap/claim context in `planForObjective` exist, but ABSA and the monthly workflow do not.

| Phase | Deliverables | Verification / Acceptance Criteria |
|---|---|---|
| **Phase 1: Foundation & Messaging Governance (MVP)** | `documents` versioning + `claims_library` table; `search_documents_hybrid` (pgvector + RRF); `voiceDocs` updated to inject approved `messaging` + claims; `checkPolicy` banned-phrase sync & claim check. | `node lib/policy/rules.check.mjs` passes; public draft with `never_say` phrase is `blocked`; `search_documents_hybrid` passes tenant-isolation test. |
| **Phase 2: Product Surface Ingestion & KPI Tree** | `lib/connectors/firecrawl.ts` (with dry-run); `ingest_product_surface` & `define_kpi_tree` tools; `kpi_tree_nodes` table; `/company` UI controls. | Ingesting a test URL extracts ICPs + pricing into Zod-validated JSON and flags a seeded `profile.pricing` mismatch. |
| **Phase 3: Competitor & SERP Intelligence** | `competitors`, `competitor_snapshots`, `lib/connectors/serp.ts` (DataForSEO + SerpApi dry-run); `monitor_competitors` tool; `weeklyCompetitorWatchWorkflow`. | Changed pricing page triggers `competitor_alert` event; unchanged `content_hash` skips LLM diff call (0 LLM cost). |
| **Phase 4: Review Mining, ODI Gaps & Closed-Loop CEO** | `mine_market_reviews` (ABSA + PII strip); `market_gaps` (ODI generated score); `synthesize_market_gaps`; `planForObjective` context injection; `monthlyGapAndMessagingWorkflow`. | `planForObjective` generates tasks referencing top `market_gaps` (`opportunity_score >= 12`) and valid `kpi_tree_nodes` metrics; `npm run lint && npm run build` pass. |

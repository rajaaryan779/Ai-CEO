# Specification: Full-Stack Search & AI Visibility Optimization (SEO + GEO + AEO)

**Status:** Architecture & Implementation Specification  
**Department:** Marketing (`marketing` agent, `lib/tools/marketing.ts`, `lib/marketing/seo.ts`)  
**Target Codebase:** Ai-CEO (`f:\Ai-CEO`)  

---

## Implementation Status (as of 2026-12-11)

> **Update 2026-12-22:** the audit, page speed, AI readiness, Search Console, keyword map, rankings, AI citation, brief, internal link, schema, llms.txt and change-monitoring tools are built, and articles are scored and gated. [`docs/seo-bot.md`](../seo-bot.md) describes what runs today; the rest of this file is the original specification.

This is a plan; only the basic SEO loop is built. The SEO / GEO / AEO Bot (`seo` in `lib/marketing/bots.ts`) has two default tools.

**Built**
- **`draft_seo_article`** `{keyword, product_url?, product_name?, angle?}` (`lib/tools/marketing.ts`): writes a 1,000–1,500-word article with a FAQ and 2–4 internal links, grounded in company data and knowledge. It clips the SEO title to 60 characters and the meta description to 155 (`lib/marketing/seo.ts`), adds a call to action, and saves a `content_items` draft (`kind='article'`, `channel='wordpress'`, `seo` jsonb from `20261126110000_seo_articles.sql`).
- **`plan_seo_refresh`** `{url, keyword?}`: fetches one of the company's own https pages, outlines it (`pageOutline`), and returns a plain-text refresh plan.
- **`publish_article`** `{content_id}` (publisher bot, public): only an approved draft goes out (with expert sign-off when the business is regulated), at most 2 articles per day. It posts to the WordPress REST API with the Rank Math title, description and focus keyword (`lib/connectors/wordpress.ts`, env `WORDPRESS_URL` / `WORDPRESS_USER` / `WORDPRESS_APP_PASSWORD`, draft status unless `WORDPRESS_POST_STATUS=publish`). Without keys it is a dry run.
- **Publish gate:** `checkPolicy` checks banned phrases and other rules, and checks claims against `claims_library` (`lib/policy/check.ts`).
- **SEO inputs from the Intelligence Bot** (see `docs/intelligence-bot.md`):
  - `expand_keywords` builds a keyword universe tagged by intent and clustered by head term, with no volumes.
  - `content_gap_analysis` compares sitemap topics.
  - `analyze_competitors` gives SERP page-type consensus, on-page SEO scoring (title / meta / H1 / schema / https) and content-quality scoring.
  - `crawl_website` reads pages and tech stack.
- **Connections:** GSC and GA4 credential forms exist in `lib/marketing/connector-schemas.ts` (stored in `department_connections`), but no code reads Search Console or CrUX data yet.

**Not built yet**
- **Tables:** `seo_keywords`, `ai_citation_checks`, `cwv_snapshots`; and the `content_items.schema_jsonld`, `geo_score`, `aeo_checks`, `author_member_id` and `last_refreshed_at` columns.
- **Tools:** `cluster_keywords`, `audit_technical_seo`, `generate_llms_txt`, `publish_llms_txt`, `probe_ai_citations`.
- **Gate checks and output:** GEO scoring, JSON-LD generation and the GEO/AEO gate rules, the minimum-internal-link gate, and the E-E-A-T author check.
- **Telemetry and workflows:** `lib/connectors/gsc.ts`, `workflows/seo-sync.ts`, `app/llms.txt/route.ts`, IndexNow, the `ai_citation_share_pct` KPI, and the `seo_geo_aeo` review facts.

---

## 1. Executive Overview & 2025–2026 Empirical Benchmarks

Traditional search engine optimization (SEO) was built for a "10 blue links" world where ranking #1 guaranteed ~25–30% of search clicks. In 2025–2026, discovery has fragmented across **traditional search (Google, Bing)**, **zero-click answer features (Featured Snippets, People Also Ask)**, and **generative AI engines (Google AI Overviews, ChatGPT Search, Perplexity, Claude)**.

For Ai-CEO (where `lib/kpis/metrics.ts` and `lib/agents/registry.ts` explicitly note that *most leads come from search* and `organic_clicks_per_week` / `organic_leads_per_week` sit at the top of the funnel), optimizing solely for traditional blue-link rankings leaves the majority of buyer impressions uncaptured. Ai-CEO must unify three disciplines into a single deterministic-plus-agentic pipeline:

1. **SEO (Search Engine Optimization):** Technical crawlability, Core Web Vitals, buying-intent keyword clustering, internal link equity, E-E-A-T, and automated content refresh loops.
2. **GEO (Generative Engine Optimization):** Structuring content and machine-readable manifests (`/llms.txt`) so LLMs and RAG-based search engines retrieve, trust, and **cite** the business as a primary source.
3. **AEO (Answer Engine Optimization):** Structuring atomic, verifiable answer blocks and `Schema.org` JSON-LD (`FAQPage`, `HowTo`, `Product`, `Article`, `Organization`) to win zero-click snippets, PAA boxes, and voice/conversational queries.

### 1.1 Empirical Industry Benchmarks (2025–2026)

| Metric / Finding | Empirical Data | Source & Year | Strategic Implication for Ai-CEO |
|---|---|---|---|
| **Google AI Overviews (AIO) CTR Impact (Position 1)** | Position-1 organic CTR dropped **34.5%** in early 2025, worsening to **-58%** by December 2025 when AIOs are present. | [Ahrefs (2025)](https://ahrefs.com/blog/ai-overviews-reduce-clicks/) | Ranking #1 on informational queries no longer guarantees traffic; content must win the **citation slot** inside the AIO. |
| **Longitudinal AIO Informational CTR Drop** | Organic CTR on AIO-impacted informational queries fell **49% to 61%**, while **branded queries** remained insulated or gained slightly. | [Seer Interactive (2025–2026)](https://www.seerinteractive.com/insights/aio-impact-on-google-ctr) | Shift `draft_seo_article` toward **high buying-intent** & **comparison** queries, and track **Branded Search Clicks** (`docs/departments/marketing.md §8`). |
| **Mid-2026 AIO Position-1 Penalty** | Position-1 rankings on SERPs with AI summaries show **~52% lower CTR** than non-AIO SERPs. | [Advanced Web Ranking (2026)](https://www.advancedwebranking.com/) | Prioritize **AI Citation Share** alongside rank position in weekly Marketing reviews. |
| **Zero-Click Search Share** | Nearly **68% of US Google searches** end without an external click (up from ~60% pre-AI). | [SparkToro / Datos](https://sparktoro.com/blog/2024-zero-click-search-study/) | Optimize AEO entity/snippet presence so brand recall happens even without a click. |
| **Real-User Click Behavior with AIO** | Users click a traditional organic result only **8% of the time** when an AIO is present vs. **15%** without an AIO. | [Pew Research](https://www.pewresearch.org/) | Being cited *inside* the generative answer is mandatory to capture the remaining high-intent referral clicks. |
| **GEO Visibility Lift (Princeton / Georgia Tech)** | Targeted GEO tactics boost visibility in generative responses by **up to 40%** across `GEO-bench` (~10,000 queries, 25 domains). | [Aggarwal et al., KDD '24 / arXiv:2311.09735](https://arxiv.org/abs/2311.09735) | Encode GEO heuristics (stats, citations, quotes) directly into `draft_seo_article` prompts and Publish Gate checks. |
| **Top GEO Tactics (Empirical Breakdown)** | **Quotation Addition:** +30–41%; **Statistics Addition:** +32–37%+; **Citation Addition:** +30–40%; **Keyword Stuffing:** fails / reduces visibility. | [Aggarwal et al., KDD '24](https://arxiv.org/abs/2311.09735) | Replace vague claims with verified stats from `documents`, expert quotes, and primary citations; reject keyword-stuffed drafts. |
| **GEO "Equalizer Effect"** | Lower-ranked sites in traditional SERPs gain disproportionately from GEO optimizations, displacing incumbents in AI answers. | [Aggarwal et al., KDD '24](https://arxiv.org/abs/2311.09735) | Startup/SMB brands (like OyeLabs) can win AI citations even before achieving high Domain Rating. |
| **`llms.txt` Adoption & Pitfalls** | **5–10%** valid adoption across tech/Tranco samples; naive HTTP `200 OK` checks overcount by >2x due to HTML fallback pages. | [llmstxt.org](https://llmstxt.org/) / [Thunderbit](https://thunderbit.com/) | Serve `/llms.txt` with strict `text/markdown; charset=utf-8` headers and validate Markdown structure in CI/audit tools. |
| **Core Web Vitals (CrUX 28-day field)** | Good thresholds: **LCP ≤ 2.5s**, **INP ≤ 200ms** (replaced FID), **CLS ≤ 0.1**. *Not* exposed in standard GSC REST API. | [Google Search Central / web.dev](https://web.dev/articles/vitals) | Query the **CrUX API** (or BigQuery CrUX) separately from the GSC Search Analytics API. |

---

## 2. Target Architecture & End-to-End Pipeline

Ai-CEO's core architectural rule (`AGENTS.md`) is: **numbers come from code, not the model**, and **public actions follow draft → gate → approve → publish**. The Search & AI Visibility pipeline extends `REGISTRY.marketing` (`lib/agents/registry.ts`), `lib/marketing/seo.ts`, `lib/policy/check.ts`, and `workflows/` without bypassing human approval or hallucinating metrics.

### 2.1 Unified SEO + GEO + AEO Pipeline

```mermaid
flowchart TD
    subgraph Telemetry["1. Telemetry & Discovery (Code / APIs)"]
        GSC["Google Search Console API\n(Clicks, Impressions, CTR, Pos)"]
        CRUX["Chrome UX Report (CrUX) API\n(LCP, INP, CLS)"]
        PROBE["AI Citation Prober\n(ChatGPT Search, Perplexity, Claude, AIO)"]
        GSC & CRUX & PROBE --> DB_OBS[("Supabase:\nseo_keywords,\ncwv_snapshots,\nai_citation_checks")]
    end

    subgraph Planning["2. Strategy & Clustering (CEO + Marketing)"]
        DB_OBS --> CLUSTER["cluster_keywords\n(Buying Intent + PAA + Decay)"]
        CLUSTER --> CEO["CEO planForObjective\n(Creates queued tasks)"]
    end

    subgraph Drafting["3. Content Generation & Enrichment"]
        CEO --> DRAFT["draft_seo_article / plan_seo_refresh\n(Reads brand, messaging, claims library)"]
        DRAFT --> ENRICH["Deterministic Enrichment (lib/marketing/seo.ts):\n- Clean HTML + CTA + Internal Links\n- GEO Audit (Stats, Citations, Quotes)\n- AEO Answer Blocks (40-60w) + JSON-LD"]
        ENRICH --> CONTENT[("content_items\nstatus = 'draft'\nseo + schema_jsonld + geo_score")]
    end

    subgraph Gate["4. Policy Engine & Publish Gate"]
        CONTENT --> PUB_TOOL["publish_article (public: true)"]
        PUB_TOOL --> POLICY["checkPolicy (lib/policy/check.ts)\n- Banned phrases & claims substantiation\n- Author + AI disclosure check\n- JSON-LD & GEO floor check"]
        POLICY -->|deny| BLOCKED["status = 'blocked'\n(publish_gate event)"]
        POLICY -->|require_approval| APPROVAL["status = 'in_review'\nFounder / Expert Reviewer\n(approvalTimerWorkflow)"]
    end

    subgraph Distribution["5. Multi-Surface Publishing"]
        APPROVAL -->|Approved| WP["WordPress REST API\n(Post + Meta + JSON-LD)"]
        APPROVAL -->|Approved| LLMS["/llms.txt & /llms-full.txt\nRegeneration"]
        WP & LLMS --> LIVE["status = 'published'\n(Triggers next Telemetry cycle)"]
    end
```

### 2.2 Publish Gate & Approval Sequence

```mermaid
sequenceDiagram
    participant M as Marketing Agent
    participant T as lib/tools/marketing.ts
    participant S as Supabase (content_items)
    participant P as checkPolicy (lib/policy/check.ts)
    participant F as Founder / Expert Reviewer
    participant W as WordPress / llms.txt

    M->>T: draft_seo_article({ keyword, product_url, angle })
    T->>T: Load companyBrief, messaging house, claims library
    T->>T: generateText() -> ArticleDraft + FAQ/HowTo JSON-LD
    T->>T: cleanHtml(), withCallToAction(), auditSeoGeoAeo()
    T->>S: Insert content_items (status: "draft", seo, geo_score, schema_jsonld)
    M->>T: publish_article({ content_id })
    T->>P: checkPolicy(businessId, "marketing", "publish_article", params)
    P->>S: Load draft text + policies (banned_phrases, public scope)
    alt Fails banned phrases / claims / GEO-AEO structural rules
        P->>S: Update status = "blocked", log publish_gate event
        P-->>M: deny
    else Passes automated checks
        P->>S: Update status = "in_review", log publish_gate event
        P-->>M: require_approval (starts approvalTimerWorkflow)
        F->>S: Approves draft (sets reviewed_by if regulated)
        S->>W: createWordPressPost() with JSON-LD + refresh /llms.txt
        W-->>S: Update status = "published", published_url
    end
```

---

## 3. Detailed Design by Sub-Capability

### 3.1 SEO (Search Engine Optimization)

#### A. Buying-Intent Keyword Clustering & Cannibalization Guard
Currently, `draft_seo_article` (`lib/tools/marketing.ts`) accepts a single `keyword` string with no check against existing articles or target URLs.
- **Intent Taxonomy:** Every keyword in `seo_keywords` is classified into one of four intents:
  1. `transactional` / `buying` (e.g., `"uber clone script"`, `"cost to build a food delivery app"` — highest priority for Ai-CEO).
  2. `commercial_comparison` (e.g., `"oyelabs vs appdupe"`, `"best white label delivery software"`).
  3. `informational_ael` (e.g., `"how does on-demand delivery dispatch work"` — targeted for AEO/GEO awareness).
  4. `navigational_brand` (monitored for branded search click growth).
- **Cluster Structure:** Keywords are grouped into **Topic Clusters** (`pillar_url`, `cluster_id`, `primary_keyword`, `secondary_keywords[]`). Before `draft_seo_article` creates a new draft, code checks `seo_keywords` and `content_items` for an existing published/drafted article targeting the same `focus_keyword` or `slug` to prevent keyword cannibalization.

#### B. Technical SEO & Core Web Vitals (CrUX + Crawlability)
- **Core Web Vitals Monitoring:** Because the Google Search Console API does **not** expose Core Web Vitals, Ai-CEO queries the **Chrome UX Report (CrUX) API** (`https://chromeuxreport.googleapis.com/v1/records:queryRecord`) at both `origin` and `url` levels:
  - **LCP (Largest Contentful Paint):** Target $\le 2,500\text{ ms}$ (75th percentile).
  - **INP (Interaction to Next Paint):** Target $\le 200\text{ ms}$ (75th percentile).
  - **CLS (Cumulative Layout Shift):** Target $\le 0.10$ (75th percentile).
  - **Fallback:** For low-traffic URLs omitted from CrUX, fall back to PageSpeed Insights (PSI) lab data.
- **Technical Audit Checks (`audit_technical_seo`):** Extends `pageOutline()` in `lib/marketing/seo.ts` to verify:
  - Exactly one `<h1>`, non-empty `<title>` ($\le 60$ chars) and `<meta name="description">` ($\le 155$ chars).
  - `<link rel="canonical">` points to the clean HTTPS URL.
  - XML sitemap presence (`/sitemap.xml`) and `robots.txt` directives.
  - No `noindex` accidental tags on money/pillar pages.

#### C. Internal Linking Graph & Anchor Equity
`internalLinks(html, site)` in `lib/marketing/seo.ts` currently only counts same-origin `<a href>` links.
- **Upgrade:** Maintain a lightweight link graph in `seo_keywords` / `content_items`:
  - Every `draft_seo_article` must include **2–4 contextual internal links** (including at least 1 link to a commercial/product page and 1 link to a sibling cluster article).
  - Enforce **anchor text diversity** (flag generic `"click here"` or `"read more"` anchors).
  - `plan_seo_refresh` identifies **orphan pages** (published URLs with 0 inbound internal links from other `content_items`) and injects them as recommended link targets.

#### D. E-E-A-T & Google People-First Compliance
Per `docs/departments/marketing.md §2 & §7`:
- **Named Author:** Every article must carry an author attribution (human team member from `team_members` or designated editor), never an unattributed bot byline.
- **AI Disclosure:** When `businesses.profile.ai_disclosure === true`, append a standardized transparency note (e.g., *"Drafted with AI research assistance and reviewed by [Author] for technical accuracy."*).
- **Claims Substantiation:** Any numeric performance claim, pricing figure, or client outcome must trace to `documents` (brand/messaging house claims library) or `businesses.profile`.

#### E. Automated Refresh Loops (Decay Detection)
- **Trigger Conditions** (evaluated weekly in `workflows/seo-sync.ts`):
  1. Page clicks dropped $\ge 20\%$ over the trailing 28 days vs. prior 28 days in GSC, OR
  2. Average position slipped from Top 3 to 4–10, OR
  3. High impressions ($\ge 1,000$/28d) with low CTR ($< 1.5\%$) or AIO displacement without citation, OR
  4. Content age $> 180$ days on a Tier-1/commercial cluster.
- **Action:** Automatically queues a `plan_seo_refresh` task for `marketing` with the GSC query delta and AI citation status pre-loaded.

---

### 3.2 GEO (Generative Engine Optimization)

GEO optimizes content for retrieval-augmented generation (RAG) and LLM synthesis across **ChatGPT Search**, **Perplexity**, **Google AI Overviews**, and **Claude**.

#### A. Empirical GEO Scoring Rubric (Princeton / Georgia Tech KDD '24)
Based on `Aggarwal et al. (2024)`, keyword stuffing fails, while **quotations, statistics, and citations** drive +30% to +41% visibility gains. `lib/marketing/seo.ts` will compute a deterministic `geo_score` (0–100) on every draft:

| GEO Signal | Target Threshold (1,000–1,500w article) | Weight | Verification Method (Code) |
|---|---|---|---|
| **Verifiable Statistics** | $\ge 3$ concrete quantitative data points (%, $, ms, counts) grounded in `documents` or cited sources | 30% | Regex/NLP extraction of numeric claims + citation proximity check |
| **Primary-Source Citations** | $\ge 2$ outbound links or named citations to authoritative primary sources (standards, docs, studies) | 25% | Count external `<a href="https://...">` to non-competitor authoritative domains |
| **Expert Quotations** | $\ge 1$ attributed `<blockquote>` or direct quote from a named domain expert / founder | 20% | Check `<blockquote>` or attributed quote pattern (`"..." — Name, Role`) |
| **Entity & Directness** | Explicit entity definition in first 100 words; declarative, low-fluff prose | 15% | Check presence of business/product entity + crisp `<p>` sentence length |
| **Anti-Stuffing Guard** | Focus keyword density $\le 2.5\%$ (no unnatural repetition) | 10% | Token frequency ratio of `focus_keyword` / `wordCount` |

#### B. Entity Clarity & Knowledge Graph Anchoring
- Every `businesses` profile maps to a canonical `Organization` entity (`name`, `url`, `logo`, `sameAs` social/directory URLs, `description`, `founder`).
- Prompts in `draft_seo_article` instruct the model to state **who** the company is, **what** category it belongs to, and **who** it serves using consistent terminology from the `messaging` house (`documents.kind = 'messaging'`).

#### C. `/llms.txt` and `/llms-full.txt` Specification & Validation
Following [`llmstxt.org`](https://llmstxt.org/):
- **`/llms.txt` Structure:**
  ```markdown
  # OyeLabs
  > OyeLabs builds custom on-demand delivery apps, SaaS platforms, and white-label marketplace solutions for startups and enterprises.

  ## Core Products & Solutions
  - [Uber Clone Script](https://oyelabs.com/uber-clone-script/): White-label ride-hailing platform with driver, rider, and dispatch apps.
  - [Food Delivery App Development](https://oyelabs.com/food-delivery-app-development/): End-to-end ordering and fleet dispatch solution.

  ## Guides & Documentation
  - [Cost to Build a Food Delivery App](https://oyelabs.com/blog/cost-to-build-food-delivery-app.md): Breakdown of MVP vs. enterprise build costs and timelines.
  ```
- **Strict Validation Rules:**
  1. Must return `HTTP 200` with `Content-Type: text/markdown; charset=utf-8` (never `text/html` fallback).
  2. Must start with a single `# <Business Name>` H1, followed by a `> <Summary>` blockquote, and `##` sections with `- [Title](URL): Description` items.
  3. Companion `/llms-full.txt` bundles the clean Markdown bodies of top-priority commercial and Help/FAQ pages for single-fetch RAG ingestion.

#### D. AI Crawler `robots.txt` Governance
Ai-CEO's `audit_technical_seo` tool explicitly separates **training crawlers** from **live search/citation crawlers**:
- **Allow Search & Citation Bots:** `OAI-SearchBot` (ChatGPT Search), `PerplexityBot` (Perplexity), `Claude-SearchBot` (Claude Search), `ChatGPT-User` (live user fetch), `Googlebot`, `Bingbot`.
- **Configurable Training Opt-Out:** `GPTBot`, `ClaudeBot`, and `Google-Extended` (control token; does not block Google Search or AIOs) can be disallowed per founder policy without harming AI search citation share.
- **WAF / CDN Check:** `audit_technical_seo` tests fetching a public URL with `OAI-SearchBot` and `PerplexityBot` user-agent headers (or checks server logs) to detect accidental Cloudflare/WAF `403` blocks.

#### E. Brand Mention & AI Citation Share Tracking
- Weekly workflow (`probe_ai_citations`) runs a curated set of 15–30 buying-intent & comparison prompts across target engines (via search-enabled LLM APIs / Perplexity API / SERP AIO parser) and logs to `ai_citation_checks`:
  - `brand_mentioned` (boolean)
  - `cited` (boolean — whether a URL on `profile.website` is hyperlinked as a source)
  - `citation_position` (1-indexed rank among cited sources)
  - `competitors_cited` (text[])
- Computes **AI Citation Share (%)** = `(queries citing our domain / total probed buying-intent queries) * 100`.

---

### 3.3 AEO (Answer Engine Optimization)

AEO targets **zero-click Featured Snippets**, **People Also Ask (PAA)**, and **conversational voice/AI answers**.

#### A. Zero-Click Answer Blocks & Conversational Query Mapping
- **Question-Driven H2/H3s:** `draft_seo_article` must map 3–5 conversational queries (e.g., *"How much does it cost to build a food delivery app in 2026?"*) to `<h2>` or `<h3>` headings.
- **40–60 Word Answer Capsule:** Immediately following each question heading, the first `<p>` must be a self-contained, **40–60 word** direct answer (no throat-clearing like *"In today's fast-paced world..."*).
- **Structured Formats for Snippet Capture:**
  - **List Snippets:** Numbered `<ol>` steps for "how-to" / process queries.
  - **Table Snippets:** Clean `<table>` with `<thead>` and `<tbody>` for pricing tiers, timelines, or feature comparisons (note: `ALLOWED` in `lib/marketing/seo.ts` already permits `table`, `thead`, `tbody`, `tr`, `th`, `td`, `ol`, `ul`, `li`!).

#### B. JSON-LD `Schema.org` Generation & Validation
For every article and landing page, Ai-CEO generates a validated `@graph` JSON-LD payload stored in `content_items.schema_jsonld`:
- **`Organization`** (site-wide / referenced via `@id`): `name`, `url`, `logo`, `sameAs`, `contactPoint`.
- **`Article` / `BlogPosting`**: `headline` ($\le 110$ chars), `description`, `author` (`Person` with `name` + `url`), `publisher` (`@id` -> `Organization`), `datePublished`, `dateModified`, `mainEntityOfPage`.
- **`FAQPage`**: Auto-extracted from the article's 3–5 FAQ `<h3>` + `<p>` pairs (`mainEntity: [{ "@type": "Question", "name": ..., "acceptedAnswer": { "@type": "Answer", "text": ... } }]`).
- **`HowTo`** (when the article contains a step-by-step `<ol>` process): `name`, `step[]` with `HowToStep`.
- **`Product`** (when `product_url` is provided and pricing/offer data exists in `businesses.profile` or `documents`): `name`, `description`, `brand`, `offers` (`Offer` with `priceCurrency`, `price` or `priceSpecification` — never invented!).

---

## 4. How to Add This to Ai-CEO (Exact Integration Points)

### 4.1 Postgres / Supabase Schema (`supabase/migrations/`)

Add a new migration extending `content_items` and creating three telemetry/planning tables:

1. **Extend `content_items`:**
   - `schema_jsonld jsonb` — validated Schema.org `@graph` object.
   - `geo_score jsonb` — deterministic breakdown `{ total, stats_count, citations_count, quotes_count, keyword_density_pct, has_answer_blocks }`.
   - `aeo_checks jsonb` — `{ faq_count, has_table_or_list, answer_capsule_ok, schema_valid }`.
   - `author_member_id uuid references team_members(id)` — named human author for E-E-A-T.
   - `last_refreshed_at timestamptz` — tracks refresh cadence.

2. **New Table: `seo_keywords`:**
   - `id uuid primary key default gen_random_uuid()`
   - `business_id uuid not null references businesses(id) on delete cascade`
   - `cluster_name text not null`
   - `keyword text not null`
   - `intent text not null check (intent in ('transactional', 'commercial', 'informational', 'navigational'))`
   - `target_url text`
   - `content_id uuid references content_items(id) on delete set null`
   - `gsc_clicks int default 0`, `gsc_impressions int default 0`, `gsc_ctr numeric`, `gsc_position numeric`
   - `aio_present boolean default false`
   - `needs_refresh boolean default false`
   - `updated_at timestamptz default now()`
   - Unique index on `(business_id, lower(keyword))`.

3. **New Table: `ai_citation_checks`:**
   - `id uuid primary key default gen_random_uuid()`
   - `business_id uuid not null references businesses(id) on delete cascade`
   - `keyword_id uuid references seo_keywords(id) on delete set null`
   - `engine text not null check (engine in ('google_aio', 'chatgpt_search', 'perplexity', 'claude_search'))`
   - `query text not null`
   - `brand_mentioned boolean not null`
   - `cited boolean not null`
   - `cited_url text`
   - `citation_position int`
   - `competitors_cited text[] default '{}'`
   - `checked_at timestamptz default now()`

4. **New Table: `cwv_snapshots`:**
   - `id uuid primary key default gen_random_uuid()`
   - `business_id uuid not null references businesses(id) on delete cascade`
   - `url text not null`
   - `form_factor text not null check (form_factor in ('PHONE', 'DESKTOP'))`
   - `lcp_ms int`, `inp_ms int`, `cls numeric(5,3)`
   - `source text not null check (source in ('crux', 'psi_lab'))`
   - `checked_at timestamptz default now()`

### 4.2 REGISTRY Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`)

> Today `draft_seo_article`, `plan_seo_refresh` and `publish_article` exist with the params in the Implementation Status. The *(enhanced)* behaviour and every *(new)* tool below are still planned.

Keep `REGISTRY.marketing` as the owner (`lib/policy/scopes.ts` requires unique tool names per department):

| Tool Name | Public? | Params | Responsibility |
|---|---|---|---|
| `draft_seo_article` *(enhanced)* | No | `{ keyword, product_url?, product_name?, angle?, author_member_id? }` | Checks `seo_keywords` for cannibalization; generates article + 40–60w answer capsules + FAQ/HowTo/Article JSON-LD + `geo_score`; saves `content_items` (`draft`). |
| `plan_seo_refresh` *(enhanced)* | No | `{ url, keyword? }` | Fetches live page + GSC decay + CrUX CWV + `ai_citation_checks`; outputs 1-hour refresh plan including missing GEO stats/quotes and AEO schema gaps. |
| `publish_article` *(enhanced)* | **Yes** | `{ content_id }` | Enforces Publish Gate + `MAX_ARTICLES_PER_DAY`; sends post + `schema_jsonld` to WordPress; triggers `/llms.txt` update if enabled. |
| `cluster_keywords` *(new)* | No | `{ seed_topics[], intent_focus? }` | Clusters GSC queries + conversational PAA prompts into buying-intent clusters in `seo_keywords`. |
| `audit_technical_seo` *(new)* | No | `{ url }` | Runs `pageOutline()` + canonical/noindex check + CrUX CWV lookup + `robots.txt` AI crawler audit (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`). |
| `generate_llms_txt` *(new)* | No | `{}` | Compiles published `content_items` + key product pages into a `content_items` draft (`kind = 'llms_txt'`) for `/llms.txt`. |
| `publish_llms_txt` *(new)* | **Yes** | `{ content_id }` | Publishes approved `/llms.txt` via connector/route after Publish Gate validation. |
| `probe_ai_citations` *(new)* | No | `{ queries[]? }` | Probes ChatGPT Search / Perplexity / Claude / Google AIO for top buying-intent keywords and writes `ai_citation_checks`. |

### 4.3 Policy Engine & Publish Gate (`lib/policy/check.ts`, `lib/marketing/seo.ts`)

Extend `lib/marketing/seo.ts` with pure, unit-tested (`seo.check.mjs`) validators called by `checkPolicy` when `tool === "publish_article"`:
1. **Existing checks:** `content_items` row exists, `banned_phrases` check (`evaluateRules`), `reviewed_by` check for `profile.regulated === true` (`assertSignedOff`).
2. **New SEO/GEO/AEO Gate Rules:**
   - **Minimum Internal Links:** `internalLinks(html, website).length >= 2` (denies orphan articles).
   - **GEO Floor:** `geo_score.total >= 50` and `keyword_density_pct <= 2.5` (blocks keyword-stuffed or zero-evidence drafts).
   - **AEO Schema Validity:** `schema_jsonld` parses cleanly and contains valid `@type: "Article"` and `"FAQPage"` (when FAQs are present).
   - **E-E-A-T Author Check:** `author_member_id` is set (or fallback to `businesses.profile` editor), and AI disclosure is present if `profile.ai_disclosure === true`.
   - **Unlisted Claims Guard:** Rejects invented statistics/pricing not grounded in `documents` or cited URLs.

### 4.4 Durable Workflows (`workflows/seo-sync.ts`)

Add a scheduled/durable workflow using Vercel `workflow` (`"use workflow"` / `"use step"`):
- **Daily GSC & CrUX Sync (`syncSearchTelemetryWorkflow`):**
  - Pulls GSC Search Analytics (`25,000` rows/req, $\le 50,000$ rows/day) and upserts `seo_keywords`.
  - Queries CrUX API for top 50 commercial/blog URLs (`cwv_snapshots`).
  - Flags `needs_refresh = true` on any URL meeting decay thresholds (§3.1.E).
- **Weekly AI Citation Probe (`weeklyAiCitationWorkflow`):**
  - Probes top 20 buying-intent queries across `google_aio`, `chatgpt_search`, `perplexity`, and `claude_search`.
  - Auto-creates a `queued` `plan_seo_refresh` task (capped at 2/week to respect `DAILY_COST_CAP_USD`) for high-impression pages where `aio_present = true` and `cited = false`.

### 4.5 Connectors & Endpoints (`lib/connectors/`, `app/`)

- **`lib/connectors/gsc.ts`:** Google Search Console OAuth 2.0 client (`https://www.googleapis.com/auth/webmasters.readonly` scope, token stored via `lib/mcp/oauth.ts` pattern or encrypted business connection) + CrUX API client (`CRUX_API_KEY`).
- **`lib/connectors/wordpress.ts`:** *(It already sends `rank_math_title`, `rank_math_description` and `rank_math_focus_keyword`; `schema_jsonld` is still to add.)* Extend `Article` payload in `createWordPressPost` to pass `schema_jsonld` (via custom REST meta field or embedded `<script type="application/ld+json">` when permitted by WP theme/plugin) alongside `rank_math_title`, `rank_math_description`, and `rank_math_focus_keyword`.
- **`app/llms.txt/route.ts`:** Next.js Route Handler serving the approved `llms.txt` document with `Content-Type: text/markdown; charset=utf-8` and `Cache-Control: public, max-age=3600`.

### 4.6 UI & Reporting (`lib/marketing/review.ts`, `lib/kpis/metrics.ts`, `app/`)

- **`lib/kpis/metrics.ts`:** Add `{ metric: "ai_citation_share_pct", label: "AI citation share", format: (v) => `${v.toFixed(1)}%` }` alongside `organic_clicks_per_week` and `organic_leads_per_week`.
- **`lib/marketing/review.ts`:** Extend `marketingReviewFacts()` with a deterministic `seo_geo_aeo` summary:
  - `articles_published_7d`, `avg_geo_score`, `gsc_clicks_7d`, `branded_clicks_7d`, `ai_citation_share_pct`, `cwv_failing_urls`, `pages_flagged_for_refresh`.
- **Approval Card (`app/` Overview):** Display `geo_score` badge, internal link count, and JSON-LD validation status alongside the full draft text (`htmlToText(body)`).

---

## 5. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Impact | Code-Enforced Guardrail |
|---|---|---|
| **LLM Hallucinated Statistics or Fake Quotes** | Violates FTC advertising substantiation rules (`docs/departments/marketing.md §2`) and destroys E-E-A-T trust. | Prompt restricts facts to `<company>` and `<documents>`; Publish Gate verifies author/source attribution; human founder approves every `publish_article`. |
| **Keyword Stuffing / "AI Slop" Penalty** | Reduces both Google rankings and GEO visibility (KDD '24 finding). | Deterministic `keyword_density_pct <= 2.5%` and `MAX_ARTICLES_PER_DAY = 2` (`lib/tools/marketing.ts`) prevent volume spam. |
| **Accidental Blocking of AI Search Bots** | Site disappears from ChatGPT Search & Perplexity citations. | `audit_technical_seo` explicitly tests `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot` in `robots.txt` and HTTP status (detecting WAF `403`s). |
| **Broken `/llms.txt` Serving HTML 200** | LLM agents ingest HTML 404/SPA shell instead of Markdown. | `publish_llms_txt` gate asserts `Content-Type: text/markdown` and valid H1 + blockquote + link-list AST. |
| **WordPress Stripping `<script type="application/ld+json">`** | AEO Schema.org markup silently disappears on publish. | Pass JSON-LD via dedicated WordPress REST meta field (consumed by Rank Math / Yoast / mu-plugin) and verify live HTML `<script type="application/ld+json">` post-publish. |
| **GSC API Quota Exhaustion (`429`)** | Sync workflow fails mid-run. | Batch Search Analytics to $\le 25,000$ rows/call ($\le 50,000$/day), reserve URL Inspection for $\le 200$ priority URLs/day (well under the 2,000/day cap), and use exponential backoff in `"use step"`. |
| **Missing CrUX Data on New/Low-Traffic Pages** | Null CWV metrics trigger false alarms. | Fall back to origin-level CrUX + PageSpeed Insights lab score (`source = 'psi_lab'`), never treating `null` as a failure. |

---

## 6. Phased Implementation Roadmap & Verification Metrics

| Phase | Scope | Key Deliverables | Verification & Acceptance Criteria |
|---|---|---|---|
| **Phase 1: Deterministic GEO/AEO Scorer & Schema** | Pure TS logic in `lib/marketing/seo.ts` + `draft_seo_article` | `auditSeoGeoAeo()`, `buildArticleJsonLd()` (`Article`, `FAQPage`, `Organization`), 40–60w answer-capsule prompt rules. | `node lib/marketing/seo.check.mjs` passes all unit cases (stats/quote detection, density cap, valid JSON-LD). |
| **Phase 2: Publish Gate & `/llms.txt`** | `lib/policy/check.ts`, `supabase/migrations/`, `app/llms.txt/route.ts` | Migration for `content_items` (`schema_jsonld`, `geo_score`, `author_member_id`); Gate blocks low-GEO or zero-link drafts; `/llms.txt` route. | `rules.check.mjs` verifies Gate denies `<2` internal links or density `>2.5%`; `GET /llms.txt` returns `200` + `text/markdown`. |
| **Phase 3: GSC + CrUX Telemetry & Refresh Loop** | `lib/connectors/gsc.ts`, `workflows/seo-sync.ts`, `seo_keywords`, `cwv_snapshots` | OAuth `webmasters.readonly` sync, CrUX API polling, `cluster_keywords`, `audit_technical_seo`, automated `plan_seo_refresh` queueing. | Dry-run & sandbox test: 20% CTR decay in `seo_keywords` queues `plan_seo_refresh` task; CWV thresholds flag `INP > 200ms`. |
| **Phase 4: AI Citation Probing & Weekly Review** | `probe_ai_citations`, `ai_citation_checks`, `lib/marketing/review.ts`, `lib/kpis/metrics.ts` | Weekly multi-engine citation probe, `ai_citation_share_pct` KPI, `marketingReviewFacts()` integration. | `review.check.mjs` matches SQL counts for `ai_citation_share_pct` and `avg_geo_score`; end-to-end `npm run build` & `npm run lint` pass. |

### 6.1 North-Star Verification Metrics
- **SEO:** `organic_clicks_per_week` (+25% QoQ on buying-intent clusters), `branded_clicks_7d`, % of commercial URLs passing all 3 CrUX CWV thresholds (`LCP ≤ 2.5s`, `INP ≤ 200ms`, `CLS ≤ 0.1`), and **0 orphan commercial pages**.
- **GEO:** `ai_citation_share_pct` across top 20 buying-intent queries (target $\ge 25\%$ within 90 days), average `geo_score >= 70` on published articles, and `100%` valid `/llms.txt` Markdown compliance.
- **AEO:** % of published articles with valid `FAQPage` + `Article` JSON-LD (`100%`), Featured Snippet / PAA capture rate on informational-commercial bridge queries, and Publish Gate compliance (`0` unsubstantiated claims published).

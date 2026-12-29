# Graph Report - Ai-CEO  (2026-12-28)

## Corpus Check
- 390 files · ~244,535 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .toml 2, .example 1)

## Summary
- 2934 nodes · 7631 edges · 121 communities (115 shown, 6 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 524 edges (avg confidence: 0.91)
- Token cost: 814,799 input · 0 output

## Graph Freshness
- Built from commit: `07d95dce`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- next
- [id]/page.tsx
- Badge
- PixelOffice.tsx
- stages.ts
- server.ts
- department.ts
- StoredProvider
- competitor-analysis.ts
- Planning and Execution Loop
- signals.check.mjs
- app/page.tsx
- draft_seo_article
- research.check.mjs
- guard.ts
- flow.ts
- retrieve.ts
- app/page.tsx
- intake.ts
- [agentKey]/secret/route.ts
- agents/executives.ts
- task-run.ts
- llm-adapter.ts
- mcp-connections.tsx
- agent-detail-page.tsx
- chat/route.ts
- draft_seo_article
- tools/creative.ts
- connections/test/route.ts
- marketing.ts
- odi.check.mjs
- scheduler.ts
- news.ts
- signals-fetch.ts
- crawler.ts
- 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings
- jobs-secrets.test.mjs
- web-search.ts
- knowledge/ingest.ts
- components.json
- validateClaims
- registry.ts
- knowledge-base.tsx
- marketing/schemas.ts
- checkPolicy
- 04-campaign-management-and-analytics.md
- auth/session.ts
- routes.mjs
- hiring.ts
- pricing.ts
- model-discovery.ts
- dependencies
- compilerOptions
- Open-Source Repository Security Audit & Feature Extraction Report
- url-safety.ts
- Paperclip Strong-Base & Dynamic Model Discovery Plan
- 2026-12-07-marketing-growth-agent-plan.md
- 4. Detailed Design: Creative Engine (Visual Asset Generation)
- 07-paperclip-office-and-agent-ui.md
- package.json
- site-changes.ts
- 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration
- knowledge.check.mjs
- 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint
- Office Room and BotSettingsDrawer
- ref_node_assert
- keywords.ts
- unsubscribe.ts
- pipeline/page.tsx
- 4. How to Add This to Ai-CEO (Exact Integration Points)
- 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline
- pipeline.ts
- assets/route.ts
- chat-threads.ts
- Campaign Approval, Mid-Point & Readout Loop Module
- usage.ts
- Marketing Department Spec
- knowledge-rag.md
- getSupabase
- session.test.mjs
- extract.ts
- budget.check.mjs
- layout.tsx
- run.mjs
- AGENTS.md Project Guide
- gate.ts
- database/route.ts
- workspace.ts
- chat-research.ts
- graph.ts
- Intelligence Bot — Skill
- chunk.ts
- Intelligence Bot
- lucide-react
- check.ts
- 3. Individual Bot / Agent Settings in Paperclip
- 07-paperclip-office-and-agent-ui.md
- getServiceSupabase
- 4. Department Settings in Paperclip
- calendar.check.mjs
- Review Focus
- assets/route.ts
- Hosting on Netlify
- scripts
- knowledge/documents/route.ts
- Review Focus
- access.test.mjs
- Dependency Graph Wakeups
- api/documents/route.ts
- 6. How to Add This to `Ai-CEO`
- Security audit, 27 December 2026
- Paperclip Strong-Base & Dynamic Model Discovery Plan
- Sales Pipeline
- Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics)
- Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan
- lockdown.sh
- priority.ts
- login/page.tsx
- Planner & Scheduler Bot: Skill
- sweep.mts
- e2e/README.md

## God Nodes (most connected - your core abstractions)
1. `getSupabase()` - 250 edges
2. `next` - 97 edges
3. `getPrimaryBusiness()` - 70 edges
4. `Button()` - 68 edges
5. `Badge()` - 66 edges
6. `guarded()` - 57 edges
7. `checkPolicy()` - 55 edges
8. `CardContent()` - 54 edges
9. `Card` - 50 edges
10. `CardHeader()` - 50 edges

## Surprising Connections (you probably didn't know these)
- `Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots` --references--> `AgentChatPanel()`  [INFERRED]
  docs/superpowers/plans/2026-12-11-agent-chat-and-priority-delegation.md → components/agent-chat-panel.tsx
- `3.2 Department / Org Hierarchy Views` --references--> `AgentIcon()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/agent-chip.tsx
- `5.1 Database & Data Layer (No Breaking Schema Changes)` --references--> `MarketingOffice()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/marketing-office.tsx
- `Task 3: Lively 3D Isometric Pixel-Styled Marketing Office (`three` MIT)` --references--> `OfficeRoom()`  [INFERRED]
  docs/superpowers/plans/2026-12-10-lively-office-separate-agent-window-and-real-connectors.md → components/marketing/office-room.tsx
- `2. Target Architecture & End-to-End Pipeline` --references--> `RealtimeRefresher()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/realtime-refresher.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Marketing content governance** — docs_departments_marketing_messaging_house, docs_departments_marketing_claims_library, docs_departments_marketing_publish_gate [EXTRACTED 0.90]
- **Knowledge ingest, graph and retrieval flow** — docs_knowledge_rag_ingest_pipeline, docs_knowledge_rag_knowledge_graph, docs_knowledge_rag_retrieval, docs_knowledge_rag_cag_pack [EXTRACTED 0.95]
- **Agent instruction files pointing to AGENTS.md** — claude, gemini, agents [EXTRACTED 1.00]
- **Intelligence-to-Planning Grounding Chain** — docs_marketing_growth_01_product_market_intelligence_market_gaps, docs_marketing_growth_01_product_market_intelligence_messaging_house, docs_marketing_growth_01_product_market_intelligence_kpi_tree, docs_marketing_growth_01_product_market_intelligence_plan_for_objective_grounding [EXTRACTED 1.00]
- **Marketing Growth Agent phased rollout (Phases 0-5)** — docs_superpowers_plans_phase_0_local_supabase_baseline, docs_superpowers_plans_phase_1_intelligence_and_claims, docs_superpowers_plans_phase_2_seo_geo_aeo_cms_export, docs_superpowers_plans_phase_3_creative_engine, docs_superpowers_plans_phase_4_calendar_scheduler_social_ga4, docs_superpowers_plans_phase_5_meta_ads_and_capi [EXTRACTED 1.00]
- **Paperclip-derived runtime hardening (discovery, adapter, budget, claim, replan, recovery)** — docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_model_discovery, docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_llm_adapter, docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_per_bot_budget, docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_atomic_claim, docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_replan_guard, docs_superpowers_plans_2026_12_10_paperclip_strong_base_and_model_discovery_recovery [EXTRACTED 1.00]
- **SEO/GEO/AEO Draft Enrichment Pipeline** — docs_marketing_growth_02_seo_geo_aeo_optimization_draft_seo_article, docs_marketing_growth_02_seo_geo_aeo_optimization_geo_scoring_rubric, docs_marketing_growth_02_seo_geo_aeo_optimization_aeo_answer_capsule, docs_marketing_growth_02_seo_geo_aeo_optimization_json_ld_schema [EXTRACTED 1.00]
- **Plan-act-learn loop components** — steve_plan_ceo_planner_agent, steve_plan_department_agents, steve_plan_policy_engine, steve_plan_world_model_simulator, steve_plan_learning_loop [EXTRACTED 1.00]
- **Durable sleep + idempotent claim publishing pattern** — docs_marketing_growth_04_campaign_management_and_analytics_scheduled_publish_workflow, docs_marketing_growth_04_campaign_management_and_analytics_atomic_claim_idempotency, docs_marketing_growth_06_social_and_cms_publishing_social_publish_workflow, docs_marketing_growth_05_paid_acquisition_meta_ads_meta_ads_sync_workflow [INFERRED 0.75]
- **Agent chat, priority delegation and session rotation flow** — docs_superpowers_plans_2026_12_11_agent_chat_and_priority_delegation_chat_panel, docs_superpowers_plans_2026_12_11_agent_chat_and_priority_delegation_chat_api, docs_superpowers_plans_2026_12_11_prompt_caching_and_session_rotation_session_rotation, docs_superpowers_plans_2026_12_11_prompt_caching_and_session_rotation_prompt_payload [INFERRED 0.85]
- **Per-agent budget, run policy and loop guard controls** — docs_marketing_growth_08_paperclip_agent_settings_and_production_architecture_budget_policies, docs_marketing_growth_08_paperclip_agent_settings_and_production_architecture_run_policy_heartbeat, docs_marketing_growth_08_paperclip_agent_settings_and_production_architecture_runaway_loop_guard, docs_marketing_growth_08_paperclip_agent_settings_and_production_architecture_bot_runs_ledger [INFERRED 0.85]
- **Governed task execution (plan, policy check, tool run, evaluate)** — agents_planning_execution_loop, agents_policy_engine_publish_gate, agents_department_registry, agents_durable_workflows [INFERRED 0.85]
- **Marketing Pre-Publish Gate Checks** — docs_marketing_growth_01_product_market_intelligence_claims_library, docs_marketing_growth_02_seo_geo_aeo_optimization_seo_publish_gate_rules, docs_marketing_growth_03_content_and_creative_engine_claim_grounding_validator, docs_marketing_growth_03_content_and_creative_engine_visual_publish_gate [INFERRED 0.85]
- **Publish Gate governance across campaigns, ads and social** — docs_marketing_growth_04_campaign_management_and_analytics_publish_gate, docs_marketing_growth_05_paid_acquisition_meta_ads_launch_meta_campaign_tool, docs_marketing_growth_06_social_and_cms_publishing_publish_gate, docs_marketing_growth_05_paid_acquisition_meta_ads_ad_spend_blocked_reason [INFERRED 0.85]

## Communities (121 total, 6 thin omitted)

### Community 0 - "next"
Cohesion: 0.06
Nodes (58): ApprovalButtons(), act(), CampaignBriefForm(), onSubmit(), EMPTY, Field(), Option, send() (+50 more)

### Community 1 - "[id]/page.tsx"
Cohesion: 0.04
Nodes (81): AgentPage(), dynamic, EVENT_WORDS, Finding, Recommendation, Report, SEVERITY, Stat() (+73 more)

### Community 2 - "Badge"
Cohesion: 0.06
Nodes (52): AgentChatPanel(), ChatMessage, Priority, PRIORITY_STYLE, SessionMeta, ADAPTER_TO_PROVIDER, AdapterType, AgentCredentialsCard() (+44 more)

### Community 3 - "PixelOffice.tsx"
Cohesion: 0.06
Nodes (55): CHARACTER_APPEARANCES, CharacterAppearance, PALETTE, BLOCKED, CEO_TERMINAL, DESK_SEATS, findPath(), GRID_H (+47 more)

### Community 4 - "stages.ts"
Cohesion: 0.10
Nodes (22): CONSENT_BASES, CONSENT_LABEL, ConsentBasis, consentRefusal(), INTENTS, LeadScore, LeadSignals, best (+14 more)

### Community 5 - "server.ts"
Cohesion: 0.10
Nodes (26): handlePost(), POST, AssignSchema, handlePost(), POST, DEPARTMENT_LIST, announceHumanTask(), completeHumanTask() (+18 more)

### Community 6 - "department.ts"
Cohesion: 0.09
Nodes (35): handlePost(), POST, handlePost(), POST, End-to-end flow, Task 9: Tab 5 — Automated Collaboration & Feedback Loop, Paperclip vs. Ai-CEO Gap Summary, Review Focus (Failure Modes to Pin with Tests) (+27 more)

### Community 7 - "StoredProvider"
Cohesion: 0.06
Nodes (34): GET, handleGet(), handlePost(), AgentMcpTool, mcpToolsFor(), runMcpTool(), log(), callTool() (+26 more)

### Community 8 - "competitor-analysis.ts"
Cohesion: 0.08
Nodes (44): AI_PATTERNS, ContentQuality, contentQuality(), countSyllables(), detectSiteFeatures(), discoverCompetitors(), EXCLUDED_DOMAINS, EXCLUDED_PATH_PARTS (+36 more)

### Community 9 - "Planning and Execution Loop"
Cohesion: 0.08
Nodes (31): Campaigns Flow, Department Registry (lib/agents/registry.ts), Durable Workflows (Vercel workflow), Executives (CFO, COO, Chief of Staff), Marketing Intelligence Bot, Knowledge RAG + Graph + CAG, MCP Integration (lib/mcp), Planning and Execution Loop (+23 more)

### Community 10 - "signals.check.mjs"
Cohesion: 0.06
Nodes (33): gdeltDate(), parseGdeltArtlist(), parseGdeltTimeline(), ab, cdx, daily, dd, gaps (+25 more)

### Community 11 - "app/page.tsx"
Cohesion: 0.09
Nodes (50): AgentsPage(), DataPage(), dynamic, dynamic, MarketingAgentDetailRoute(), dynamic, MarketingDepartmentPage(), DraftsPage() (+42 more)

### Community 12 - "draft_seo_article"
Cohesion: 0.05
Nodes (35): Closed-Loop Marketing Lifecycle, Durable Publish Scheduler (workflows/publish.ts, planned), Real Analytics Replaces Simulation (GA4, GSC, Meta Insights), Four-Phase Implementation Roadmap, Claims Library (claims_library table), Competitor Monitoring (snapshots, pricing, SERP share), Firecrawl / DataForSEO / SerpApi Connectors (not built), Hybrid pgvector + tsvector RRF Search (k=60) (+27 more)

### Community 13 - "research.check.mjs"
Cohesion: 0.11
Nodes (22): classifyPageType(), PageSignals, PageType, clean(), collectSchemaTypes(), ExtractedPage, extractPage(), meta() (+14 more)

### Community 14 - "guard.ts"
Cohesion: 0.13
Nodes (25): handlePost(), POST, GET, handleGet(), handlePost(), POST, handlePost(), POST (+17 more)

### Community 15 - "flow.ts"
Cohesion: 0.07
Nodes (44): handlePost(), POST, handlePost(), POST, Step-by-Step Marketing Lifecycle, 1. Executive Overview & Real-World Benchmarks, 2. Target Architecture & End-to-End Pipeline, 5. Risks, Guardrails, Compliance & Failure Modes (+36 more)

### Community 16 - "retrieve.ts"
Cohesion: 0.10
Nodes (30): GET, handleGet(), QuerySchema, cache, formatPack(), knowledgePack(), PACK_KINDS, PackDoc (+22 more)

### Community 17 - "app/page.tsx"
Cohesion: 0.08
Nodes (34): Decision, DecisionLog(), DEFAULT_EVENT_ICON, dynamic, Event, EVENT_ICON, EXEC_LABEL, Home() (+26 more)

### Community 18 - "intake.ts"
Cohesion: 0.06
Nodes (28): POST(), handlePost(), POST, onSubmit(), onSubmit(), send(), 3.1 Content Planning & Calendar, 3.2 Automated Post Scheduling (+20 more)

### Community 19 - "[agentKey]/secret/route.ts"
Cohesion: 0.16
Nodes (15): GET, handleGet(), handlePatch(), PATCH, DELETE, handleDelete(), handlePost(), maskApiKey() (+7 more)

### Community 20 - "agents/executives.ts"
Cohesion: 0.08
Nodes (35): AGENT_IDS, GovernanceSchema, handlePut(), PUT, ago(), briefFacts(), Business, clip() (+27 more)

### Community 21 - "task-run.ts"
Cohesion: 0.14
Nodes (24): Task 3: Marketing Workspace API Routes (`/api/marketing/*`), Research Summary: Paperclip vs. Ai-CEO, Task 1: Database Migration (`agent_messages` + `tasks.priority` & `tasks.bot_id`), Task 2: Priority Ranking & Sub-Agent Routing (`lib/agents/priority.ts`, `ceo.ts`, `workflows/task-run.ts`, `department.ts`), Task 3: Unified Agent Chat & Delegation API (`/api/agents/[agentKey]/chat`), Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots, generateJson(), ReviewerId (+16 more)

### Community 22 - "llm-adapter.ts"
Cohesion: 0.09
Nodes (39): Prompt Caching & Automatic Session Rotation Implementation Plan, Task 2: Multi-Provider Prompt Caching & Cache Token Extraction, Task 4: Wire Into `/api/agents/[agentKey]/chat` & `AgentChatPanel` UI, claudeBinary(), execFileAsync, generateText(), runAnthropicApi(), runClaude() (+31 more)

### Community 23 - "mcp-connections.tsx"
Cohesion: 0.15
Nodes (21): ConnectionsPage(), dynamic, AddMcpServerForm(), onSubmit(), Check(), DepartmentPicker(), EMPTY, Field() (+13 more)

### Community 24 - "agent-detail-page.tsx"
Cohesion: 0.10
Nodes (15): AGENT_OPTIONS, AgentNotification, AssetDocument, AssetMedia, DEPARTMENT_OPTIONS, AgentChatWorkspace(), ChatThread, groupLabel() (+7 more)

### Community 25 - "chat/route.ts"
Cohesion: 0.10
Nodes (49): GET, getOrCreateDirectObjective(), handleGet(), handlePost(), finalizeAssistantTurn(), POST, PostSchema, Task 1: DB Migration & Local Store Session Support (+41 more)

### Community 26 - "draft_seo_article"
Cohesion: 0.10
Nodes (38): 3.1 SEO (Search Engine Optimization), 4.1 Postgres / Supabase Schema (`supabase/migrations/`), 4.2 REGISTRY Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), 4.4 Durable Workflows (`workflows/seo-sync.ts`), 4.5 Connectors & Endpoints (`lib/connectors/`, `app/`), 4. How to Add This to Ai-CEO (Exact Integration Points), A. Buying-Intent Keyword Clustering & Cannibalization Guard, B. Technical SEO & Core Web Vitals (CrUX + Crawlability) (+30 more)

### Community 27 - "tools/creative.ts"
Cohesion: 0.10
Nodes (35): GET, handleGet(), claims, slides, draftProblems(), joinSlides(), platformFor(), PlatformRule (+27 more)

### Community 28 - "connections/test/route.ts"
Cohesion: 0.12
Nodes (25): GET, handleGet(), handlePost(), POST, handlePost(), POST, TestConnectionSchema, verifyLivePlatform() (+17 more)

### Community 29 - "marketing.ts"
Cohesion: 0.10
Nodes (28): 4. Consolidated `Ai-CEO` Integration Blueprint, A. Database Schema Additions (`supabase/migrations/`), B. `REGISTRY.marketing.tools` & Workflows Summary, 5.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), C. Queue, Retry & Idempotency, 5.2 Department Registry (`lib/agents/registry.ts`), Global Constraints, Phase 2: SEO / GEO / AEO, Multi-CMS Publishing & PDF/Word Export Plan (+20 more)

### Community 30 - "odi.check.mjs"
Cohesion: 0.11
Nodes (19): competitorFactsForModel(), CompetitorInput, contentSha256(), hasContentChanged(), h1, h2, ranked, clamp10() (+11 more)

### Community 31 - "scheduler.ts"
Cohesion: 0.16
Nodes (31): handlePost(), POST, Booked, bookedOn(), capFor(), capKey(), HOURS, isTimeZone() (+23 more)

### Community 32 - "news.ts"
Cohesion: 0.12
Nodes (16): Article, dailyCounts(), decodeXml(), dedupeArticles(), detectSpikes(), isoOrEmpty(), parseGoogleNewsRss(), Spike (+8 more)

### Community 33 - "signals-fetch.ts"
Cohesion: 0.12
Nodes (28): atsApiUrl(), findAtsBoards(), findCareersLinks(), findPricingLinks(), parseWaybackCdx(), pickEvenly(), allowed(), collectHiring() (+20 more)

### Community 34 - "crawler.ts"
Cohesion: 0.13
Nodes (21): CrawledPage, crawlOne(), CrawlSummary, crawlWebsite(), allowed(), detectChallengePage(), discoverSitemapPages(), loadRobots() (+13 more)

### Community 35 - "08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings"
Cohesion: 0.20
Nodes (10): 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings, 1. Executive Overview & Industry Benchmarks, 2. Target Architecture & End-to-End Pipeline, 5.1 Automatic Task Routing (CEO / Department -> Specialist Bot), 5.2 Inter-Bot Collaboration & Handoffs, 5.3 Outcome Feedback Loop, 5. Automatic Task Assignment, Inter-Bot Collaboration & Feedback Loop, 7. Risks, Guardrails, Compliance & Failure Modes (+2 more)

### Community 36 - "jobs-secrets.test.mjs"
Cohesion: 0.15
Nodes (13): bearerMatches(), EXECUTIVES, id(), parseJob(), config, jobsBackground(), config, sweepBackground() (+5 more)

### Community 37 - "web-search.ts"
Cohesion: 0.17
Nodes (24): clean(), dedupeSearchResults(), engineCooldownUntil, execFileAsync, fetchJsonWithTimeout(), isBlockError(), keylessEngine(), parseBraveHtml() (+16 more)

### Community 38 - "knowledge/ingest.ts"
Cohesion: 0.22
Nodes (14): Older writers, buildGraphForDocument(), buildGraphNow(), bumpEpoch(), g, indexRow(), ingestDocument(), IngestInput (+6 more)

### Community 39 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 40 - "validateClaims"
Cohesion: 0.06
Nodes (39): Autonomous AI Marketing & Growth Agent Implementation Plan, Open-Source Repository Selection & Integration Strategy, Phase 0: Environment, Supabase & Baseline Verification, Phase 1: Product & Market Intelligence + Claims Grounding, Phase 2: Search & AI Visibility (SEO, GEO, AEO) & CMS Pipeline, Phase 3: Content & Visual Creative Engine, Phase 5: Paid Acquisition (Meta Ads Manager + CAPI), Review Focus (+31 more)

### Community 41 - "registry.ts"
Cohesion: 0.12
Nodes (19): DepartmentId, REGISTRY, ToolCtx, ToolFn, ToolResult, findContact(), scoreLead(), creativeTools (+11 more)

### Community 42 - "knowledge-base.tsx"
Cohesion: 0.11
Nodes (16): formatBytes(), GraphEntity, GraphRelation, IndexStatus, KbDocument, KINDS, KnowledgeBase(), reindex() (+8 more)

### Community 43 - "marketing/schemas.ts"
Cohesion: 0.08
Nodes (33): DELETE, GET, handleDelete(), handlePost(), POST, handlePatch(), PATCH, handlePatch() (+25 more)

### Community 44 - "checkPolicy"
Cohesion: 0.05
Nodes (53): 1. Purpose & Core Design Invariants, 2. Specification Index, 3. How Everything Works Together in Marketing, 5. Recommended Phased Implementation Roadmap, Autonomous AI Marketing & Growth Agent — Master Architecture & Summary, 01 — Product & Market Intelligence Specification, 1. Executive Overview & Empirical Benchmarks, 2.1 High-Level Intelligence Pipeline (+45 more)

### Community 45 - "04-campaign-management-and-analytics.md"
Cohesion: 0.07
Nodes (27): Campaign Lifecycle (lib/campaigns/flow.ts, workflows/campaign.ts), Frequency Capping & Send Windows, GA4 Data API v1 runReport Sync, GA4 Measurement Protocol CRM Events, KPI Intake (lib/kpis/ingest.ts), Publish Gate (lib/policy/check.ts), scheduledPublishWorkflow (workflows/publish.ts), simulateKpiEffect (lib/world/simulate.ts) (+19 more)

### Community 46 - "auth/session.ts"
Cohesion: 0.22
Nodes (16): back(), login(), perAddress, perEmail, POST, logout(), POST, allowedEmails() (+8 more)

### Community 47 - "routes.mjs"
Cohesion: 0.14
Nodes (15): register(), ensureLocalSearxng(), g, isHealthy(), cache, checks, failed, apiRoutes (+7 more)

### Community 48 - "hiring.ts"
Cohesion: 0.16
Nodes (15): Ats, AtsBoard, BOARD_PATTERNS, countBy(), diffRoles(), HIRING_KEYWORDS, keywordHits(), NOT_TOKENS (+7 more)

### Community 49 - "pricing.ts"
Cohesion: 0.13
Nodes (23): AMOUNT, CLEAN(), currencyCode(), dedupePlans(), diffPricing(), index(), dropComparisonEchoes(), extractPricesFromText() (+15 more)

### Community 50 - "model-discovery.ts"
Cohesion: 0.11
Nodes (30): DiscoverSchema, handlePost(), POST, chatUrlFor(), handlePost(), POST, TestSchema, chatEndpointFor() (+22 more)

### Community 51 - "dependencies"
Cohesion: 0.07
Nodes (37): dependencies, @base-ui/react@^1.9.0, class-variance-authority@^0.7.1, cn@^0.5.2, @huggingface/transformers@^4.3.2, linkedom@^0.18.15, lucide-react@^1.78.0, mammoth@^1.13.1 (+29 more)

### Community 52 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 53 - "Open-Source Repository Security Audit & Feature Extraction Report"
Cohesion: 0.33
Nodes (6): 1. Executive Selection (Only the Repos We Need), 2. Static Security Audit Findings, 3. Exact Feature Extraction Blueprint, A. From `kcsujeet/ilamy-calendar` → `Ai-CEO` (`/calendar`), B. From `oliverames/meta-mcp-server` → `Ai-CEO` (`lib/connectors/meta/`), Open-Source Repository Security Audit & Feature Extraction Report

### Community 54 - "url-safety.ts"
Cohesion: 0.19
Nodes (13): Limits, terms of use and honesty rules, assertPublicHost(), BLOCKED_HOSTS, isPublicHttpsUrl(), isPublicIp(), PRIVATE, readCapped(), safeFetch() (+5 more)

### Community 55 - "Paperclip Strong-Base & Dynamic Model Discovery Plan"
Cohesion: 0.36
Nodes (8): Per-Agent Chat & Priority Task Delegation Plan, agent_messages table and tasks.priority/bot_id, Unified /api/agents/[agentKey]/chat endpoint, AgentChatPanel shared component, Per-Agent Chat & Priority-Wise Task Delegation Plan, Task priority ranking (lib/agents/priority.ts), agent_chat_sessions table, Automatic session rotation with chained compaction (lib/agents/session.ts)

### Community 56 - "2026-12-07-marketing-growth-agent-plan.md"
Cohesion: 0.11
Nodes (17): Multi-CMS Adapters (WordPress, Ghost, Webflow, MDX), SEO/GEO/AEO Lint (lib/marketing/seo.ts), IndexNow Post-Publish Discovery, WordPress Connector (lib/connectors/wordpress.ts), Multi-CMS connectors and IndexNow, GA4 Data API + Measurement Protocol connector, scoreGeoAeo, JSON-LD and /llms.txt, odiScore ODI gap scoring (+9 more)

### Community 57 - "4. Detailed Design: Creative Engine (Visual Asset Generation)"
Cohesion: 0.40
Nodes (5): 4.1 Dual-Engine Routing Matrix, 4.2 Programmatic Template-Based Rendering, 4.3 Generative AI Image/Video APIs & Brand Guardrails, 4.4 Storage & Asset Lifecycle, 4. Detailed Design: Creative Engine (Visual Asset Generation)

### Community 58 - "07-paperclip-office-and-agent-ui.md"
Cohesion: 0.17
Nodes (10): deriveBotStatus (lib/marketing/bots.ts), Employee Room Pixel-Art Office (office-room.tsx), Paperclip Agent Settings & Production Architecture, bot_secrets (scoped per-agent keys), marketing_bot_configs Table, Model Profiles (cheap vs default), resolveAgentModelConfig (lib/agents/llm-adapter.ts), Trust Presets & Low-Trust Boundaries (+2 more)

### Community 59 - "package.json"
Cohesion: 0.11
Nodes (19): eslintConfig, devDependencies, eslint@^9, eslint-config-next@16.4.6, @netlify/functions@^7.1.1, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20 (+11 more)

### Community 60 - "site-changes.ts"
Cohesion: 0.15
Nodes (16): contentGaps(), diffSitemaps(), bump(), firstSegment(), GapTopic, MAX_SITEMAP_URLS, normalizeLoc(), parseSitemapEntries() (+8 more)

### Community 61 - "05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration"
Cohesion: 0.08
Nodes (26): 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration, 1.1 Strategic Role in Ai-CEO, 1.2 Empirical Industry Benchmarks (2025–2026), 1.3 Meta Marketing API Version Lifecycle (2025–2026), 1. Executive Overview & Real-World Benchmarks, 2.1 End-to-End Architecture Flowchart, 2.2 Sequence Diagram: Draft -> Gate -> Launch & CAPI Deduplication, 2. Target Architecture & End-to-End Pipeline (+18 more)

### Community 62 - "knowledge.check.mjs"
Cohesion: 0.12
Nodes (18): isServerless(), EMBED_DIM, EMBED_MODEL, embedQuery(), embedTexts(), Extractor, extractor(), g (+10 more)

### Community 63 - "07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint"
Cohesion: 0.13
Nodes (15): 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint, 1.1 What Paperclip (`ultron`) Actually Implements, 1.2 Industry Benchmarks & Best Practices (2025–2026), 1. Executive Overview & Key Findings, 2. Target Architecture & End-to-End Pipeline, 3.1 Visual Office, Agent Presence & Status Animations, 3.2 Department / Org Hierarchy Views, 3.3 Standalone Workspace Layout & Clean Navigation (+7 more)

### Community 64 - "Office Room and BotSettingsDrawer"
Cohesion: 0.20
Nodes (10): Standalone Marketing Department Workspace Plan, Hierarchical budget_policies and budget_incidents (company->department->bot), Collaboration & Feedback Loop tab (handoffs), MARKETING_BOTS canonical six bots (lib/marketing/bots.ts), Office Room and BotSettingsDrawer, Planner & Scheduler (@ilamy/calendar tab), WorkspaceShell 5-tab standalone route (/departments/marketing), marketing_department_settings / marketing_bot_configs / marketing_handoffs tables (+2 more)

### Community 65 - "ref_node_assert"
Cohesion: 0.16
Nodes (18): BasicsSchema, handlePut(), PUT, CompanyPage(), dynamic, amount, brief, ok (+10 more)

### Community 66 - "keywords.ts"
Cohesion: 0.21
Nodes (15): buildKeywordUniverse(), classifyIntent(), expansionQueries(), headTerm(), KeywordCluster, KeywordIntent, KeywordRow, normalizeKeyword() (+7 more)

### Community 67 - "unsubscribe.ts"
Cohesion: 0.14
Nodes (19): GET(), page(), POST(), unsubscribe(), 3.1 Grounding in the Messaging House & Claims Library (Zero-Hallucination Architecture), 3.2 Long-Form SEO Blog Posts (`draft_seo_article`), 3.3 Lifecycle Newsletters & Behavioral Nurture (`draft_newsletter`, `draft_lifecycle_email`), 3.4 Multi-Platform Social & Community Copy (`draft_social_post`, `draft_community_reply`) (+11 more)

### Community 68 - "pipeline/page.tsx"
Cohesion: 0.19
Nodes (15): Contact, daysSince(), Deal, DealCard(), dynamic, LOST_OPTIONS, PipelinePage(), plain() (+7 more)

### Community 69 - "4. How to Add This to Ai-CEO (Exact Integration Points)"
Cohesion: 0.07
Nodes (26): 1.1 Empirical Industry Benchmarks (2025–2026), 1. Executive Overview & 2025–2026 Empirical Benchmarks, 2.1 Unified SEO + GEO + AEO Pipeline, 2.2 Publish Gate & Approval Sequence, 2. Target Architecture & End-to-End Pipeline, 3.2 GEO (Generative Engine Optimization), 3.3 AEO (Answer Engine Optimization), 3. Detailed Design by Sub-Capability (+18 more)

### Community 70 - "06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline"
Cohesion: 0.10
Nodes (20): 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline, 1.1 Real-World Industry Benchmarks & Platform Shifts (2025–2026), 1. Executive Overview & Empirical Benchmarks (2025–2026), 2.1 Social Media OAuth, Scheduling & Publishing Flow, 2.2 Automated Blog Generation & Multi-CMS Publishing Pipeline, 2. Target Architecture & End-to-End Pipelines, 3.1 LinkedIn Community Management / Posts API, 3.2 X (Twitter) API v2 (+12 more)

### Community 71 - "pipeline.ts"
Cohesion: 0.24
Nodes (11): handlePost(), POST, handlePost(), POST, addContact(), ContactInput, firstBusinessId(), moveDeal() (+3 more)

### Community 72 - "assets/route.ts"
Cohesion: 0.18
Nodes (12): CreateSchema, GET, handleGet(), handlePost(), POST, DeliverableFile, escapeHtml(), markdownToSimpleHtml() (+4 more)

### Community 73 - "chat-threads.ts"
Cohesion: 0.18
Nodes (18): GET, handleGet(), handlePost(), POST, PostSchema, ChatThread, closeOpenSessions(), groupIntoThreads() (+10 more)

### Community 74 - "Campaign Approval, Mid-Point & Readout Loop Module"
Cohesion: 0.22
Nodes (12): communityByPlatform(), CommunityPost, engagement(), ENTITIES, HnHit, parseHnHits(), parseRedditListing(), RedditChild (+4 more)

### Community 75 - "usage.ts"
Cohesion: 0.19
Nodes (9): add(), all, events, sales, today, empty(), usageByAgent(), UsageEvent (+1 more)

### Community 76 - "Marketing Department Spec"
Cohesion: 0.19
Nodes (14): Marketing Department Spec, Campaign System, Claims Library, Growth Department (planned), Launch Tiers, Messaging House, Six Marketing Sub-Bots, Sales Department Spec (+6 more)

### Community 77 - "knowledge-rag.md"
Cohesion: 0.10
Nodes (20): API, Backfill and reindex, Database (`supabase/migrations/20261214000000_knowledge_graph_rag.sql`), Delete a document, Files and caches, Graph, Ingest Pipeline (extract, chunk, embed, graph), Knowledge backend: local vector RAG + knowledge graph + CAG (+12 more)

### Community 78 - "getSupabase"
Cohesion: 0.07
Nodes (41): handlePost(), POST, BodySchema, handlePost(), POST, Body, POST, envName (+33 more)

### Community 79 - "session.test.mjs"
Cohesion: 0.15
Nodes (12): securityHeaders(), createLimiter(), e(), nextConfig, env, forged, headers, none (+4 more)

### Community 80 - "extract.ts"
Cohesion: 0.23
Nodes (9): BY_EXT, BY_MIME, extractText(), htmlToText(), MAX_FILE_BYTES, MAX_TEXT_CHARS, SourceType, sourceTypeFor() (+1 more)

### Community 81 - "budget.check.mjs"
Cohesion: 0.14
Nodes (11): blockedBot, ceoCredit, daily, life, monthly, now, okBot, policies (+3 more)

### Community 82 - "layout.tsx"
Cohesion: 0.24
Nodes (7): geist, geistMono, metadata, RootLayout(), unbounded, Mark(), Spotlight()

### Community 83 - "run.mjs"
Cohesion: 0.16
Nodes (15): app(), check(), crashes, db(), failures, functions, login(), me (+7 more)

### Community 84 - "AGENTS.md Project Guide"
Cohesion: 0.21
Nodes (11): AGENTS.md Project Guide, Claude CLI Agent Runtime (claude-cli.ts), Graphify Knowledge Graph (graphify-out), LLM Adapter (per-agent provider routing), DESIGN.md Ember Design System, Knowledge base UI, Verifying retrieval, Non-technical startup founder (target user) (+3 more)

### Community 85 - "gate.ts"
Cohesion: 0.24
Nodes (13): clean(), deniedResponse(), gate(), GateRequest, gateRequest(), GateResult, isPublicPath(), SAFE_METHODS (+5 more)

### Community 86 - "database/route.ts"
Cohesion: 0.22
Nodes (10): DELETE, GET, handleDelete(), handleGet(), handlePost(), POST, scopeKeyOf(), deleteDocument() (+2 more)

### Community 87 - "workspace.ts"
Cohesion: 0.10
Nodes (26): handleGet(), ADAPTER_TO_PROVIDER, AdapterType, EnvRow, PROVIDER_TO_ADAPTER, PUBLIC_SET, SecretProvider, AnimatedBotRig (+18 more)

### Community 88 - "chat-research.ts"
Cohesion: 0.20
Nodes (19): ChatResearch, newsBlock(), pageBlock(), researchForChat(), searchBlock(), withTimeout(), cacheKeyFor(), cut (+11 more)

### Community 89 - "graph.ts"
Cohesion: 0.14
Nodes (21): CAG pack (`knowledgePack`), Pipeline, Retrieval (`retrieveKnowledge`), generateJsonForAgent(), resolveAgentModelConfig(), ResolvedAgentModel, listLocalSecrets(), groupChunks() (+13 more)

### Community 90 - "Intelligence Bot — Skill"
Cohesion: 0.12
Nodes (13): Marketing Task Flow and Handoffs, intel_snapshots table, Intelligence Signal Tools, Competitor analysis (adapted from claude-seo's competitor workflow), Competitor Analysis Procedure, From research to messaging, Intelligence Bot — Skill, Market signals (free sources, numbers computed by the tools) (+5 more)

### Community 91 - "chunk.ts"
Cohesion: 0.27
Nodes (8): blocksOf(), chunkDocument, chunkText(), hardSplit(), tailOf(), chunks, text, KnowledgeScope

### Community 92 - "Intelligence Bot"
Cohesion: 0.25
Nodes (8): Data sources and how each tool uses them, Intelligence Bot, Keys, Original tools (`lib/tools/intelligence.ts`), Signal tools (`lib/tools/intelligence-signals.ts`), Storage, Tools, Verifying

### Community 93 - "lucide-react"
Cohesion: 0.33
Nodes (7): DepartmentHeader(), StatPill(), ThemeToggle(), apply(), toggle(), Task 4: Standalone Route Shell, CSS Isolation & Overview `OrgMap` Routing, lucide-react

### Community 94 - "check.ts"
Cohesion: 0.11
Nodes (24): 4.3 Policy Engine & Publish Gate (`lib/policy/check.ts`, `lib/marketing/seo.ts`), 4.3 Policy Engine, Publish Gate & Spend Caps (`lib/policy/`), Phase 4: Open-Source Calendar, Social Planner, Durable Scheduler & GA4, Task 10: Durable Post Scheduler & Frequency Cap Engine, Task 11: Direct Social Connectors (LinkedIn, X, Instagram) + Optional Postiz MCP Sidecar, Task 9: Embed `kcsujeet/ilamy-calendar` & UTM Taxonomy, ClaimRecord, NEXT_STATUS (+16 more)

### Community 95 - "3. Individual Bot / Agent Settings in Paperclip"
Cohesion: 0.22
Nodes (9): 3.1 Model & Adapter Selection, 3.2 System Instructions & Persona, 3.3 Tool & Capability Permissions ("Permitted vs. Installed"), 3.4 Budget & Cost Caps, 3.5 Heartbeat, Schedule & Run Policy, 3.6 Approval Gates, 3.7 Status, Pause, Kill Controls & Config Versioning, 3.8 Logs, Liveness & Run History (+1 more)

### Community 96 - "07-paperclip-office-and-agent-ui.md"
Cohesion: 0.29
Nodes (6): Paperclip AgentCapsule & AgentStatusCapsule, BotSettingsDrawer vs BotInspectorDrawer, 64px Collapsible Sidebar Rail, Paperclip OrgChart Pan/Zoom Canvas, Employees & Hierarchy Tab (org-hierarchy.tsx), Marketing Workspace Shell (workspace-shell.tsx)

### Community 97 - "getServiceSupabase"
Cohesion: 0.11
Nodes (23): DELETE, handleDelete(), handlePost(), maskApiKey(), POST, SecretUpsertSchema, handlePost(), POST (+15 more)

### Community 98 - "4. Department Settings in Paperclip"
Cohesion: 0.29
Nodes (7): 4.1 Department Definition (`@paperclipai/teams-catalog`), 4.2 Department-Level Budgets, 4.3 Routing Rules & Stage Automation (`pipelines`, `pipeline_stages`, `pipeline_transitions`), 4.4 Escalation Policies & Watchdogs, 4.5 Connected Channels, MCPs & Secrets, 4.6 Team Hierarchy & Human Supervisors, 4. Department Settings in Paperclip

### Community 99 - "calendar.check.mjs"
Cohesion: 0.22
Nodes (8): at(), caps, friday, full, slot(), tagged, utm, toLocalInput()

### Community 100 - "Review Focus"
Cohesion: 0.17
Nodes (11): Meta ODAX Campaign/AdSet/Creative/Ad Hierarchy, Meta Ads, CAPI and adSpendBlockedReason / evaluateAdFatigue, oliverames/meta-mcp-server (MIT, extract selected modules), Per-bot budget enforcement (spendBlockedReason botId), evaluateAdFatigue learning-phase guardrail, Global Constraints, Phase 5: Free Direct Meta Business + Facebook Ads + CAPI & Fatigue Guardrails Plan, Review Focus (+3 more)

### Community 101 - "assets/route.ts"
Cohesion: 0.29
Nodes (6): AgentNotification, AssetDocument, AssetMedia, GET, handleGet(), inferBotKeyFromText()

### Community 102 - "Hosting on Netlify"
Cohesion: 0.25
Nodes (7): 1. A database of its own, 2. Accounts, 3. Netlify environment variables, 4. Deploy, Alternatives, Hosting on Netlify, What differs from running it locally

### Community 103 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 104 - "knowledge/documents/route.ts"
Cohesion: 0.21
Nodes (12): bad(), DELETE, DocResult, FieldsSchema, GET, handleDelete(), handleGet(), handlePost() (+4 more)

### Community 105 - "Review Focus"
Cohesion: 0.29
Nodes (7): Global Constraints, Phase 4: `ilamy-calendar`, Durable Scheduler, Direct Social Connectors & GA4 Plan, Review Focus, Task 1: Embed `kcsujeet/ilamy-calendar` & Strict UTM Taxonomy, Task 2: Durable Post Scheduler & Frequency Cap Engine, Task 3: Direct Social Connectors (LinkedIn, X, Instagram/Meta Pages), Task 5: Phase 4 Integration & Verification Gate

### Community 106 - "access.test.mjs"
Cohesion: 0.29
Nodes (6): SESSION_COOKIE, env, PUBLIC, same, SECRET, visitors

### Community 108 - "api/documents/route.ts"
Cohesion: 0.33
Nodes (10): DELETE, DocumentSchema, fail(), firstBusinessId(), handleDelete(), handlePost(), handlePut(), log() (+2 more)

### Community 109 - "6. How to Add This to `Ai-CEO`"
Cohesion: 0.33
Nodes (6): 6.1 Postgres Schema Additions (`supabase/migrations/`), 6.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`), 6.4 Durable Workflows (`workflows/`), 6.5 Connectors & MCP Context Hygiene (`lib/mcp/agent-tools.ts`), 6.6 UI Pages (`app/`), 6. How to Add This to `Ai-CEO`

### Community 110 - "Security audit, 27 December 2026"
Cohesion: 0.40
Nodes (4): Fixed, Security audit, 27 December 2026, Still open, Tests

### Community 111 - "Paperclip Strong-Base & Dynamic Model Discovery Plan"
Cohesion: 0.22
Nodes (10): Agent settings window /departments/marketing/agents/[botId], bot_secrets per-agent API key isolation, Paperclip Strong-Base & Dynamic Model Discovery Plan, Atomic queued->running task claim and concurrency guard, Multi-provider llm-adapter (AgentExecutionOverrides), discoverModels dynamic model discovery, reapStaleRunningTasks and heartbeat cron recovery, Prompt Caching & Automatic Session Rotation Plan (+2 more)

### Community 113 - "Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics)"
Cohesion: 0.18
Nodes (9): Knowledge Graph RAG (384-d, three scopes), Marketing Head (REGISTRY.marketing), Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics), Content & Creative Bot (creative), draft_lifecycle_email and 10% Holdout, Platform-Aware Social Copy (LinkedIn, X, Instagram, Reddit), Template Draft Tools (social, newsletter, press, community reply), Programmatic creative renderer (Satori/Sharp/pdf-lib) (+1 more)

### Community 114 - "Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan"
Cohesion: 0.40
Nodes (5): Global Constraints, Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan, Review Focus, Task 1: Configure `.env.local` & Push Schema + Seed, Task 2: Phase 0 Unit, Build & Live Local Integration Gate

### Community 115 - "lockdown.sh"
Cohesion: 0.70
Nodes (4): ask(), check(), run(), lockdown.sh script

### Community 116 - "priority.ts"
Cohesion: 0.43
Nodes (5): sorted, priorityRank(), sortTasksByPriority(), TASK_PRIORITIES, TaskPriority

## Knowledge Gaps
- **56 isolated node(s):** `RFC-9309`, `RFC-9309`, `RFC-9309`, `Creative layer (splash, spotlight, glow ring)`, `Department colours (lib/agents/colors.ts)` (+51 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1034 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `getSupabase` to `[id]/page.tsx`, `server.ts`, `department.ts`, `StoredProvider`, `app/page.tsx`, `guard.ts`, `flow.ts`, `retrieve.ts`, `app/page.tsx`, `intake.ts`, `[agentKey]/secret/route.ts`, `agents/executives.ts`, `task-run.ts`, `llm-adapter.ts`, `mcp-connections.tsx`, `chat/route.ts`, `draft_seo_article`, `tools/creative.ts`, `connections/test/route.ts`, `marketing.ts`, `odi.check.mjs`, `scheduler.ts`, `news.ts`, `signals-fetch.ts`, `knowledge/ingest.ts`, `registry.ts`, `marketing/schemas.ts`, `checkPolicy`, `ref_node_assert`, `unsubscribe.ts`, `pipeline/page.tsx`, `pipeline.ts`, `chat-threads.ts`, `database/route.ts`, `workspace.ts`, `graph.ts`, `check.ts`, `assets/route.ts`, `knowledge/documents/route.ts`, `api/documents/route.ts`?**
  _High betweenness centrality (0.299) - this node is a cross-community bridge._
- **What connects `RFC-9309`, `RFC-9309`, `RFC-9309` to the rest of the system?**
  _56 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `next` be split into smaller, more focused modules?**
  _Cohesion score 0.05663474692202462 - nodes in this community are weakly interconnected._
- **Why does `checkPolicy()` connect `checkPolicy` to `[id]/page.tsx`, `Badge`, `department.ts`, `StoredProvider`, `flow.ts`, `draft_seo_article`, `marketing.ts`, `08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings`, `validateClaims`, `Open-Source Repository Security Audit & Feature Extraction Report`, `05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration`, `07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint`, `unsubscribe.ts`, `06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline`, `getSupabase`, `check.ts`, `Review Focus`, `6. How to Add This to `Ai-CEO``?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Should `[id]/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.042777155655095184 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `[id]/page.tsx`, `Badge`, `server.ts`, `department.ts`, `StoredProvider`, `app/page.tsx`, `guard.ts`, `flow.ts`, `retrieve.ts`, `app/page.tsx`, `intake.ts`, `[agentKey]/secret/route.ts`, `agents/executives.ts`, `mcp-connections.tsx`, `chat/route.ts`, `tools/creative.ts`, `connections/test/route.ts`, `scheduler.ts`, `marketing/schemas.ts`, `model-discovery.ts`, `dependencies`, `ref_node_assert`, `pipeline.ts`, `assets/route.ts`, `chat-threads.ts`, `getSupabase`, `session.test.mjs`, `layout.tsx`, `gate.ts`, `database/route.ts`, `workspace.ts`, `lucide-react`, `getServiceSupabase`, `assets/route.ts`, `knowledge/documents/route.ts`, `api/documents/route.ts`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Should `Badge` be split into smaller, more focused modules?**
  _Cohesion score 0.06310958118187034 - nodes in this community are weakly interconnected._
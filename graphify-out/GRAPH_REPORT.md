# Graph Report - Ai-CEO  (2026-12-11)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2477 nodes · 6430 edges · 113 communities (106 shown, 7 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 462 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a9be90d3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- next
- [id]/page.tsx
- Badge
- PixelOffice.tsx
- pipeline/page.tsx
- getSupabase
- department.ts
- StoredProvider
- competitor-analysis.ts
- STEVE_PLAN.md
- signals.check.mjs
- CardContent
- draft_seo_article
- research.check.mjs
- workspace.ts
- flow.ts
- retrieve.ts
- app/page.tsx
- 1. Executive Overview & Real-World Benchmarks
- getPrimaryBusiness
- agents/executives.ts
- planForObjective
- llm-adapter.ts
- mcp-connections.tsx
- agent-detail-page.tsx
- chat/route.ts
- draft_seo_article
- intake.ts
- connections/test/route.ts
- marketing.ts
- tools/intelligence.ts
- local-store.ts
- intelligence-signals.ts
- signals-fetch.ts
- planner-scheduler.tsx
- 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings
- check.ts
- web-search.ts
- knowledge/ingest.ts
- components.json
- validateClaims
- registry.ts
- knowledge-base.tsx
- marketing/schemas.ts
- 01 — Product & Market Intelligence Specification
- Meta Ads Connector (lib/connectors/meta-ads.ts)
- Autonomous AI Marketing & Growth Agent Implementation Plan
- claude-cli.ts
- hiring.ts
- pricing.ts
- model-discovery.ts
- dependencies
- compilerOptions
- 2026-12-07-repo-security-audit-and-extraction.md
- knowledge.check.mjs
- Paperclip Strong-Base & Dynamic Model Discovery Plan
- 2026-12-07-marketing-growth-agent-plan.md
- B. `REGISTRY.marketing.tools` & Workflows Summary
- 07-paperclip-office-and-agent-ui.md
- package.json
- checkPolicy
- 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration
- knowledge/documents/route.ts
- 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint
- Lively 3D Office, Separate Agent Window & Real Connectors Plan
- ref_node_assert
- keywords.ts
- unsubscribe.ts
- graph.ts
- 4. How to Add This to Ai-CEO (Exact Integration Points)
- 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline
- Flow C: Outcome Evaluation & Lessons Module
- assets/route.ts
- Marketing Messaging House & Claims Library Module
- Campaign Approval, Mid-Point & Readout Loop Module
- usage.ts
- Marketing Department Spec
- API
- 3. Detailed Design for Each Sub-Capability
- SocialConnector Abstraction (lib/connectors/social/)
- extract.ts
- budget.check.mjs
- layout.tsx
- three-office.tsx
- 3.2 GEO (Generative Engine Optimization)
- review.check.mjs
- 04-campaign-management-and-analytics.md
- 3. Capability 1: Direct Social Media Account Connections
- intelligence-bot.md
- 3. Individual Bot / Agent Settings in Paperclip
- Intelligence Bot — Skill
- api/documents/route.ts
- Intelligence Bot
- Knowledge backend: local vector RAG + knowledge graph + CAG
- Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics)
- Review Focus
- priority.ts
- deliverables.ts
- knowledge-rag.md
- Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan
- Review Focus
- eslint.config.mjs
- 4. Detailed Design: Creative Engine (Visual Asset Generation)
- scripts
- @base-ui/react
- Sales Department Spec
- @huggingface/transformers
- Dependency Graph Wakeups
- motion
- react-dom@19.3.0
- shadcn@^4.23.0
- @supabase/supabase-js
- Sales Pipeline

## God Nodes (most connected - your core abstractions)
1. `getSupabase()` - 227 edges
2. `next` - 90 edges
3. `Button()` - 66 edges
4. `Badge()` - 63 edges
5. `getPrimaryBusiness()` - 61 edges
6. `checkPolicy()` - 55 edges
7. `CardContent()` - 51 edges
8. `Card` - 48 edges
9. `CardHeader()` - 47 edges
10. `CardTitle()` - 47 edges

## Surprising Connections (you probably didn't know these)
- `3.2 Department / Org Hierarchy Views` --references--> `AgentIcon()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/agent-chip.tsx
- `Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots` --references--> `AgentChatPanel()`  [INFERRED]
  docs/superpowers/plans/2026-12-11-agent-chat-and-priority-delegation.md → components/agent-chat-panel.tsx
- `2. Target Architecture & End-to-End Pipeline` --references--> `RealtimeRefresher()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/realtime-refresher.tsx
- `3.4 Tech Stack Comparison (Paperclip vs. Ai-CEO)` --references--> `RealtimeRefresher()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/realtime-refresher.tsx
- `6. Risks, Guardrails & Failure Modes` --references--> `RealtimeRefresher()`  [INFERRED]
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

## Communities (113 total, 7 thin omitted)

### Community 0 - "next"
Cohesion: 0.05
Nodes (81): ApprovalButtons(), act(), CampaignBriefForm(), onSubmit(), EMPTY, Field(), Option, send() (+73 more)

### Community 1 - "[id]/page.tsx"
Cohesion: 0.05
Nodes (68): AgentPage(), dynamic, EVENT_WORDS, Finding, Recommendation, Report, SEVERITY, Stat() (+60 more)

### Community 2 - "Badge"
Cohesion: 0.07
Nodes (50): dynamic, MarketingDepartmentPage(), BotSettingsDrawer(), PUBLIC_SET, HandoffRow, ConnectorsTab(), closeModal(), disconnectPlatform() (+42 more)

### Community 3 - "PixelOffice.tsx"
Cohesion: 0.07
Nodes (55): CHARACTER_APPEARANCES, CharacterAppearance, PALETTE, BLOCKED, CEO_TERMINAL, DESK_SEATS, findPath(), GRID_H (+47 more)

### Community 4 - "pipeline/page.tsx"
Cohesion: 0.07
Nodes (48): POST(), POST(), Contact, daysSince(), Deal, DealCard(), dynamic, LOST_OPTIONS (+40 more)

### Community 5 - "getSupabase"
Cohesion: 0.07
Nodes (44): DELETE(), POST(), POST(), AGENT_IDS, GovernanceSchema, PUT(), GET(), GET() (+36 more)

### Community 6 - "department.ts"
Cohesion: 0.08
Nodes (43): POST(), End-to-end flow, Task 9: Tab 5 — Automated Collaboration & Feedback Loop, Paperclip vs. Ai-CEO Gap Summary, Task 1: Dynamic Model Discovery & Custom Endpoint Fetching (API + UI), Task 2: Real Multi-Provider Runtime Adapter Layer, Task 3: Per-Bot Budget Enforcement & Accurate Spend Attribution, Task 4: Atomic Task Claiming, Concurrency Guard & Runtime Policy Enforcement (+35 more)

### Community 7 - "StoredProvider"
Cohesion: 0.06
Nodes (25): GET(), Body, POST(), envName, POST(), ServerSchema, callTool(), envFor() (+17 more)

### Community 8 - "competitor-analysis.ts"
Cohesion: 0.07
Nodes (46): AI_PATTERNS, ContentQuality, countSyllables(), detectSiteFeatures(), discoverCompetitors(), EXCLUDED_DOMAINS, EXCLUDED_PATH_PARTS, EXCLUDED_TLD_SUFFIXES (+38 more)

### Community 9 - "STEVE_PLAN.md"
Cohesion: 0.07
Nodes (40): AGENTS.md Project Guide, Campaigns Flow, Claude CLI Agent Runtime (claude-cli.ts), Department Registry (lib/agents/registry.ts), Durable Workflows (Vercel workflow), Executives (CFO, COO, Chief of Staff), Graphify Knowledge Graph (graphify-out), Marketing Intelligence Bot (+32 more)

### Community 10 - "signals.check.mjs"
Cohesion: 0.05
Nodes (43): ab, cdx, daily, dd, gaps, gd, gh, headed (+35 more)

### Community 11 - "CardContent"
Cohesion: 0.19
Nodes (33): CompanyPage(), ConnectionsPage(), DataPage(), dynamic, dynamic, KnowledgePage(), EventTable(), TaskTable() (+25 more)

### Community 12 - "draft_seo_article"
Cohesion: 0.05
Nodes (35): Closed-Loop Marketing Lifecycle, Durable Publish Scheduler (workflows/publish.ts, planned), Real Analytics Replaces Simulation (GA4, GSC, Meta Insights), Four-Phase Implementation Roadmap, Claims Library (claims_library table), Competitor Monitoring (snapshots, pricing, SERP share), Firecrawl / DataForSEO / SerpApi Connectors (not built), Hybrid pgvector + tsvector RRF Search (k=60) (+27 more)

### Community 13 - "research.check.mjs"
Cohesion: 0.09
Nodes (37): Limits, terms of use and honesty rules, crawlOne(), crawlWebsite(), detectChallengePage(), discoverSitemapPages(), loadRobots(), parseSitemapXml(), prioritizeSitemapUrls() (+29 more)

### Community 14 - "workspace.ts"
Cohesion: 0.11
Nodes (32): GET(), POST(), generateJson(), distillLessons(), LessonsSchema, BotDeskAnimation, BotWorkStatus, seo (+24 more)

### Community 15 - "flow.ts"
Cohesion: 0.13
Nodes (30): POST(), POST(), Step-by-Step Marketing Lifecycle, D. Replacing `lib/world/simulate.ts` with Real GA4 → `kpi_snapshots` Ingestion, 4.4 Durable Workflows (`workflows/`), Task 12: GA4 Data API + Measurement Protocol (Replacing `lib/world/simulate.ts`), approveCampaign(), BriefSchema (+22 more)

### Community 16 - "retrieve.ts"
Cohesion: 0.10
Nodes (30): GET(), QuerySchema, cache, formatPack(), knowledgePack(), PACK_KINDS, PackDoc, buildContext() (+22 more)

### Community 17 - "app/page.tsx"
Cohesion: 0.10
Nodes (25): dynamic, Decision, DecisionLog(), DEFAULT_EVENT_ICON, dynamic, Event, EVENT_ICON, EXEC_LABEL (+17 more)

### Community 18 - "1. Executive Overview & Real-World Benchmarks"
Cohesion: 0.07
Nodes (35): 1. Purpose & Core Design Invariants, 2. Specification Index, 3. How Everything Works Together in Marketing, 4. Consolidated `Ai-CEO` Integration Blueprint, 5. Recommended Phased Implementation Roadmap, A. Database Schema Additions (`supabase/migrations/`), Autonomous AI Marketing & Growth Agent — Master Architecture & Summary, 1. Executive Overview & Real-World Benchmarks (+27 more)

### Community 19 - "getPrimaryBusiness"
Cohesion: 0.14
Nodes (29): GET(), GET(), PATCH(), DELETE(), maskApiKey(), POST(), SecretUpsertSchema, PATCH() (+21 more)

### Community 20 - "agents/executives.ts"
Cohesion: 0.11
Nodes (28): BasicsSchema, PUT(), POST(), POST(), ago(), briefFacts(), Business, clip() (+20 more)

### Community 21 - "planForObjective"
Cohesion: 0.13
Nodes (29): POST(), POST(), POST(), POST(), Task 3: Marketing Workspace API Routes (`/api/marketing/*`), Global Constraints, Paperclip Strong-Base & Dynamic Model Discovery Implementation Plan, Review Focus (Failure Modes to Pin with Tests) (+21 more)

### Community 22 - "llm-adapter.ts"
Cohesion: 0.12
Nodes (30): Prompt Caching & Automatic Session Rotation Implementation Plan, Task 2: Multi-Provider Prompt Caching & Cache Token Extraction, Task 4: Wire Into `/api/agents/[agentKey]/chat` & `AgentChatPanel` UI, callProviderPayload(), callProviderText(), consumeSseLines(), DEFAULT_MODEL_BY_PROVIDER, generateTextForAgent() (+22 more)

### Community 23 - "mcp-connections.tsx"
Cohesion: 0.11
Nodes (28): dynamic, AddMcpServerForm(), onSubmit(), Check(), DepartmentPicker(), EMPTY, Field(), McpServerItem() (+20 more)

### Community 24 - "agent-detail-page.tsx"
Cohesion: 0.08
Nodes (21): dynamic, MarketingAgentDetailRoute(), AGENT_OPTIONS, AgentAssetsPanel(), AgentNotification, AssetDocument, AssetMedia, attachAssetToAgentChat() (+13 more)

### Community 25 - "chat/route.ts"
Cohesion: 0.17
Nodes (24): getOrCreateDirectObjective(), POST(), PostSchema, Task 3: Automatic Session Rotation & Chained Compaction (`lib/agents/session.ts`), normalizeChatReply(), ResolvedAgentChat, ActiveSession, fallback (+16 more)

### Community 26 - "draft_seo_article"
Cohesion: 0.15
Nodes (27): 3.1 SEO (Search Engine Optimization), 4.2 REGISTRY Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), A. Buying-Intent Keyword Clustering & Cannibalization Guard, B. Technical SEO & Core Web Vitals (CrUX + Crawlability), C. Internal Linking Graph & Anchor Equity, D. E-E-A-T & Google People-First Compliance, E. Automated Refresh Loops (Decay Detection), 4.1 End-to-End Pipeline Stages (+19 more)

### Community 27 - "intake.ts"
Cohesion: 0.09
Nodes (21): POST(), POST(), 3.1 Content Planning & Calendar, 3.2 Automated Post Scheduling, 3.3 Performance Tracking via Google Analytics (GA4), 3. Detailed Design for Each Sub-Capability, A. Authentication & Credential Storage, A. Durable Workflow Scheduling (`workflows/publish.ts`) (+13 more)

### Community 28 - "connections/test/route.ts"
Cohesion: 0.13
Nodes (23): GET(), POST(), POST(), TestConnectionSchema, verifyLivePlatform(), VerifyResult, ChannelDiscoveryResult, DiscoveredChannel (+15 more)

### Community 29 - "marketing.ts"
Cohesion: 0.14
Nodes (24): 5.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), C. Queue, Retry & Idempotency, 5.2 Department Registry (`lib/agents/registry.ts`), CommunityResult, postCommunityReply(), emailLive(), NewsletterEmail, sendNewsletterEmails() (+16 more)

### Community 30 - "tools/intelligence.ts"
Cohesion: 0.11
Nodes (21): competitorFactsForModel(), contentSha256(), hasContentChanged(), h1, h2, ranked, clamp10(), MarketGapInput (+13 more)

### Community 31 - "local-store.ts"
Cohesion: 0.17
Nodes (25): DELETE(), maskApiKey(), POST(), SecretUpsertSchema, Task 1: DB Migration & Local Store Session Support, appendLocalMessage(), chatKey(), createLocalSession() (+17 more)

### Community 32 - "intelligence-signals.ts"
Cohesion: 0.11
Nodes (20): Article, dailyCounts(), decodeXml(), dedupeArticles(), detectSpikes(), isoOrEmpty(), parseGoogleNewsRss(), Spike (+12 more)

### Community 33 - "signals-fetch.ts"
Cohesion: 0.14
Nodes (23): USER_AGENT, gdeltDate(), parseGdeltArtlist(), parseGdeltTimeline(), findPricingLinks(), parseWaybackCdx(), pickEvenly(), collectNews() (+15 more)

### Community 34 - "planner-scheduler.tsx"
Cohesion: 0.09
Nodes (14): ADAPTER_TO_PROVIDER, AdapterType, AgentCredentialsCard(), BotModelTier, PROVIDER_TO_ADAPTER, SecretProvider, CHANNEL_FORMAT_OPTIONS, ContentRow (+6 more)

### Community 35 - "08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings"
Cohesion: 0.09
Nodes (23): 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings, 1. Executive Overview & Industry Benchmarks, 2. Target Architecture & End-to-End Pipeline, 4.1 Department Definition (`@paperclipai/teams-catalog`), 4.2 Department-Level Budgets, 4.3 Routing Rules & Stage Automation (`pipelines`, `pipeline_stages`, `pipeline_transitions`), 4.4 Escalation Policies & Watchdogs, 4.5 Connected Channels, MCPs & Secrets (+15 more)

### Community 36 - "check.ts"
Cohesion: 0.13
Nodes (20): Phase 4: Open-Source Calendar, Social Planner, Durable Scheduler & GA4, Task 10: Durable Post Scheduler & Frequency Cap Engine, Task 11: Direct Social Connectors (LinkedIn, X, Instagram) + Optional Postiz MCP Sidecar, Task 9: Embed `kcsujeet/ilamy-calendar` & UTM Taxonomy, ClaimRecord, NEXT_STATUS, bannedPhrasesIn(), act() (+12 more)

### Community 37 - "web-search.ts"
Cohesion: 0.19
Nodes (22): clean(), dedupeSearchResults(), engineCooldownUntil, execFileAsync, fetchJsonWithTimeout(), isBlockError(), keylessEngine(), parseBraveHtml() (+14 more)

### Community 38 - "knowledge/ingest.ts"
Cohesion: 0.16
Nodes (19): DELETE(), POST(), Older writers, scopeKeyOf(), toPgVector(), buildGraphForDocument(), buildGraphNow(), bumpEpoch() (+11 more)

### Community 39 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 40 - "validateClaims"
Cohesion: 0.13
Nodes (20): Global Constraints, Phase 1: Product & Market Intelligence, Hybrid Search & Claims Grounding Plan, Review Focus, Task 1: Intelligence & Claims Library Schema Migration, Task 2: Deterministic Claim Grounding Validator (`validateClaims`), Task 3: ODI Gap Scoring, Competitor Diffing & Intelligence Workflow, Task 4: Phase 1 Integration & Verification Gate, approved (+12 more)

### Community 41 - "registry.ts"
Cohesion: 0.10
Nodes (17): POST(), acceptRecommendation(), EXEC_NAMES, Recommendation, ReportBody, DepartmentId, REGISTRY, ToolCtx (+9 more)

### Community 42 - "knowledge-base.tsx"
Cohesion: 0.12
Nodes (16): formatBytes(), GraphEntity, GraphRelation, IndexStatus, KbDocument, KINDS, KnowledgeBase(), reindex() (+8 more)

### Community 43 - "marketing/schemas.ts"
Cohesion: 0.14
Nodes (16): PATCH(), POST(), CreateWithMediaSchema, MediaUrlSchema, normalizeMediaPayload(), PATCH(), PatchWithMediaSchema, POST() (+8 more)

### Community 44 - "01 — Product & Market Intelligence Specification"
Cohesion: 0.10
Nodes (20): 01 — Product & Market Intelligence Specification, 1. Executive Overview & Empirical Benchmarks, 2.1 High-Level Intelligence Pipeline, 2.2 Sequence: Scheduled Intelligence Refresh to `planForObjective`, 2. Target Architecture & End-to-End Pipeline, 3.1 Deep Product Understanding, 3.2 Domain Research & Competitor Analysis, 3.3 Market Gap Identification & Use-Case Mapping (+12 more)

### Community 45 - "Meta Ads Connector (lib/connectors/meta-ads.ts)"
Cohesion: 0.12
Nodes (15): Frequency Capping & Send Windows, Publish Gate (lib/policy/check.ts), scheduledPublishWorkflow (workflows/publish.ts), adSpendBlockedReason (lib/policy/budget.ts), Meta BUC Rate Limits & Header Backoff, launch_meta_campaign Registry Tool, Meta Ads Connector (lib/connectors/meta-ads.ts), meta-ads-sync Workflow (+7 more)

### Community 46 - "Autonomous AI Marketing & Growth Agent Implementation Plan"
Cohesion: 0.10
Nodes (20): Autonomous AI Marketing & Growth Agent Implementation Plan, Global Constraints, Open-Source Repository Selection & Integration Strategy, Phase 0: Environment, Supabase & Baseline Verification, Phase 1: Product & Market Intelligence + Claims Grounding, Phase 2: Search & AI Visibility (SEO, GEO, AEO) & CMS Pipeline, Phase 3: Content & Visual Creative Engine, Phase 5: Paid Acquisition (Meta Ads Manager + CAPI) (+12 more)

### Community 47 - "claude-cli.ts"
Cohesion: 0.15
Nodes (12): register(), claudeBinary(), execFileAsync, generateText(), runClaude(), TokenUsage, tokenUsageFrom(), UsageCallback (+4 more)

### Community 48 - "hiring.ts"
Cohesion: 0.14
Nodes (19): Ats, atsApiUrl(), AtsBoard, BOARD_PATTERNS, countBy(), diffRoles(), findAtsBoards(), findCareersLinks() (+11 more)

### Community 49 - "pricing.ts"
Cohesion: 0.18
Nodes (19): AMOUNT, CLEAN(), currencyCode(), dedupePlans(), diffPricing(), extractPricesFromText(), extractPricing(), ISO (+11 more)

### Community 50 - "model-discovery.ts"
Cohesion: 0.16
Nodes (17): buildDiscoveryHeaders(), buildDiscoveryUrls(), cache, anthHeaders, customHeaders, customModels, geminiModels, openAiModels (+9 more)

### Community 51 - "dependencies"
Cohesion: 0.10
Nodes (20): dependencies, class-variance-authority@^0.7.1, linkedom@^0.18.15, lucide-react@^1.78.0, mammoth@^1.13.1, @mozilla/readability@^0.6.0, next@16.4.6, react@19.3.0 (+12 more)

### Community 52 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 53 - "2026-12-07-repo-security-audit-and-extraction.md"
Cohesion: 0.12
Nodes (15): GA4 Data API + Measurement Protocol connector, Meta Ads, CAPI and adSpendBlockedReason / evaluateAdFatigue, Durable post scheduler (nextAvailableSlot, workflows/publish.ts), SocialConnector (LinkedIn, X, Instagram), 1. Executive Selection (Only the Repos We Need), 2. Static Security Audit Findings, 3. Exact Feature Extraction Blueprint, A. From `kcsujeet/ilamy-calendar` → `Ai-CEO` (`/calendar`) (+7 more)

### Community 54 - "knowledge.check.mjs"
Cohesion: 0.13
Nodes (15): EMBED_DIM, EMBED_MODEL, embedQuery(), embedTexts(), g, chunks, ctx, firstTail (+7 more)

### Community 55 - "Paperclip Strong-Base & Dynamic Model Discovery Plan"
Cohesion: 0.14
Nodes (18): Agent settings window /departments/marketing/agents/[botId], bot_secrets per-agent API key isolation, Paperclip Strong-Base & Dynamic Model Discovery Plan, Atomic queued->running task claim and concurrency guard, Multi-provider llm-adapter (AgentExecutionOverrides), discoverModels dynamic model discovery, reapStaleRunningTasks and heartbeat cron recovery, Per-Agent Chat & Priority Task Delegation Plan (+10 more)

### Community 56 - "2026-12-07-marketing-growth-agent-plan.md"
Cohesion: 0.18
Nodes (9): Multi-CMS connectors and IndexNow, Programmatic creative renderer (Satori/Sharp/pdf-lib), scoreGeoAeo, JSON-LD and /llms.txt, odiScore ODI gap scoring, validateClaims claims grounding validator, POST /api/marketing/connections/test credential validation (SSRF-guarded), search_documents_hybrid pgvector+tsvector RRF, Blog export docx/PDF (lib/marketing/export.ts) (+1 more)

### Community 57 - "B. `REGISTRY.marketing.tools` & Workflows Summary"
Cohesion: 0.24
Nodes (17): B. `REGISTRY.marketing.tools` & Workflows Summary, 1. Executive Overview & Real-World Benchmarks, 2. Target Architecture & End-to-End Pipeline, 3.1 Grounding in the Messaging House & Claims Library (Zero-Hallucination Architecture), 3.2 Long-Form SEO Blog Posts (`draft_seo_article`), 3.3 Lifecycle Newsletters & Behavioral Nurture (`draft_newsletter`, `draft_lifecycle_email`), 3.4 Multi-Platform Social & Community Copy (`draft_social_post`, `draft_community_reply`), 3. Detailed Design: Automated Content Creation (+9 more)

### Community 58 - "07-paperclip-office-and-agent-ui.md"
Cohesion: 0.12
Nodes (14): Paperclip AgentCapsule & AgentStatusCapsule, BotSettingsDrawer vs BotInspectorDrawer, 64px Collapsible Sidebar Rail, deriveBotStatus (lib/marketing/bots.ts), Employee Room Pixel-Art Office (office-room.tsx), Paperclip OrgChart Pan/Zoom Canvas, Employees & Hierarchy Tab (org-hierarchy.tsx), Marketing Workspace Shell (workspace-shell.tsx) (+6 more)

### Community 59 - "package.json"
Cohesion: 0.16
Nodes (16): devDependencies, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5, name (+8 more)

### Community 60 - "checkPolicy"
Cohesion: 0.17
Nodes (16): 5.1 Postgres Schema Extensions (`supabase/migrations/`), 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`), 5.4 Durable Workflows (`workflows/task-run.ts`), 5.5 Connectors (`lib/connectors/`), 5.6 UI Pages (`app/`), 5. How to Add This to Ai-CEO (Exact Integration Points), 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`), Global Constraints (+8 more)

### Community 61 - "05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration"
Cohesion: 0.12
Nodes (16): 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration, 1.1 Strategic Role in Ai-CEO, 1.2 Empirical Industry Benchmarks (2025–2026), 1.3 Meta Marketing API Version Lifecycle (2025–2026), 1. Executive Overview & Real-World Benchmarks, 2.1 End-to-End Architecture Flowchart, 2.2 Sequence Diagram: Draft -> Gate -> Launch & CAPI Deduplication, 2. Target Architecture & End-to-End Pipeline (+8 more)

### Community 62 - "knowledge/documents/route.ts"
Cohesion: 0.21
Nodes (13): bad(), DELETE(), DocResult, FieldsSchema, GET(), JsonSchema, optional(), POST() (+5 more)

### Community 63 - "07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint"
Cohesion: 0.13
Nodes (15): 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint, 1.1 What Paperclip (`ultron`) Actually Implements, 1.2 Industry Benchmarks & Best Practices (2025–2026), 1. Executive Overview & Key Findings, 2. Target Architecture & End-to-End Pipeline, 3.1 Visual Office, Agent Presence & Status Animations, 3.2 Department / Org Hierarchy Views, 3.3 Standalone Workspace Layout & Clean Navigation (+7 more)

### Community 64 - "Lively 3D Office, Separate Agent Window & Real Connectors Plan"
Cohesion: 0.14
Nodes (13): Standalone Marketing Department Workspace Plan, Hierarchical budget_policies and budget_incidents (company->department->bot), Collaboration & Feedback Loop tab (handoffs), MARKETING_BOTS canonical six bots (lib/marketing/bots.ts), Office Room and BotSettingsDrawer, Planner & Scheduler (@ilamy/calendar tab), WorkspaceShell 5-tab standalone route (/departments/marketing), marketing_department_settings / marketing_bot_configs / marketing_handoffs tables (+5 more)

### Community 65 - "ref_node_assert"
Cohesion: 0.19
Nodes (11): amount, brief, ok, companyBrief(), isBlank(), Profile, PROFILE_FIELDS, profileCompleteness() (+3 more)

### Community 66 - "keywords.ts"
Cohesion: 0.23
Nodes (14): buildKeywordUniverse(), classifyIntent(), expansionQueries(), headTerm(), KeywordCluster, KeywordIntent, KeywordRow, normalizeKeyword() (+6 more)

### Community 67 - "unsubscribe.ts"
Cohesion: 0.27
Nodes (11): GET(), page(), POST(), unsubscribe(), subs, token, newsletterRecipients(), norm() (+3 more)

### Community 68 - "graph.ts"
Cohesion: 0.20
Nodes (13): CAG pack (`knowledgePack`), Pipeline, Retrieval (`retrieveKnowledge`), generateJsonForAgent(), ResolvedAgentModel, listLocalSecrets(), groupChunks(), mergeDescription() (+5 more)

### Community 69 - "4. How to Add This to Ai-CEO (Exact Integration Points)"
Cohesion: 0.14
Nodes (14): 1.1 Empirical Industry Benchmarks (2025–2026), 1. Executive Overview & 2025–2026 Empirical Benchmarks, 2.1 Unified SEO + GEO + AEO Pipeline, 2.2 Publish Gate & Approval Sequence, 2. Target Architecture & End-to-End Pipeline, 4.1 Postgres / Supabase Schema (`supabase/migrations/`), 4.3 Policy Engine & Publish Gate (`lib/policy/check.ts`, `lib/marketing/seo.ts`), 4.4 Durable Workflows (`workflows/seo-sync.ts`) (+6 more)

### Community 70 - "06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline"
Cohesion: 0.14
Nodes (14): 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline, 1.1 Real-World Industry Benchmarks & Platform Shifts (2025–2026), 1. Executive Overview & Empirical Benchmarks (2025–2026), 2.1 Social Media OAuth, Scheduling & Publishing Flow, 2.2 Automated Blog Generation & Multi-CMS Publishing Pipeline, 2. Target Architecture & End-to-End Pipelines, 4. Capability 2: Automated Blog Generation & CMS Publishing Pipeline, 5.1 Postgres Schema Additions (`supabase/migrations/`) (+6 more)

### Community 71 - "Flow C: Outcome Evaluation & Lessons Module"
Cohesion: 0.21
Nodes (12): classifyPageType(), PageSignals, PageType, clean(), collectSchemaTypes(), ExtractedPage, extractPage(), DetectedTech (+4 more)

### Community 72 - "assets/route.ts"
Cohesion: 0.21
Nodes (11): AgentNotification, AssetDocument, AssetMedia, GET(), inferBotKeyFromText(), CreateSchema, GET(), POST() (+3 more)

### Community 73 - "Marketing Messaging House & Claims Library Module"
Cohesion: 0.23
Nodes (10): GET(), blocksOf(), chunkDocument, chunkText(), hardSplit(), tailOf(), chunks, text (+2 more)

### Community 74 - "Campaign Approval, Mid-Point & Readout Loop Module"
Cohesion: 0.22
Nodes (12): communityByPlatform(), CommunityPost, engagement(), ENTITIES, HnHit, parseHnHits(), parseRedditListing(), RedditChild (+4 more)

### Community 75 - "usage.ts"
Cohesion: 0.21
Nodes (9): add(), all, events, sales, today, empty(), usageByAgent(), UsageEvent (+1 more)

### Community 76 - "Marketing Department Spec"
Cohesion: 0.25
Nodes (9): Marketing Department Spec, Campaign System, Claims Library, Growth Department (planned), Launch Tiers, Messaging House, Intelligence Original Tools, CAG Pack (+1 more)

### Community 77 - "API"
Cohesion: 0.18
Nodes (10): API, Delete a document, Graph, List documents, Reindex, Search, Upload documents, KnowledgeBase component (+2 more)

### Community 78 - "3. Detailed Design for Each Sub-Capability"
Cohesion: 0.18
Nodes (11): 3.1 Meta Marketing API Hierarchy, ODAX, Advantage+ & Bidding, 3.2 Meta Conversions API (CAPI) & Deduplication, 3.3 Authentication, Permissions, Rate Limits & Sandbox vs Live, 3.4 Bounded Autonomous Optimization Loop, 3. Detailed Design for Each Sub-Capability, Deduplication & Event Match Quality (EMQ >= 8.0), Endpoint & Payload, Object Hierarchy (+3 more)

### Community 79 - "SocialConnector Abstraction (lib/connectors/social/)"
Cohesion: 0.18
Nodes (9): Multi-CMS Adapters (WordPress, Ghost, Webflow, MDX), SEO/GEO/AEO Lint (lib/marketing/seo.ts), IndexNow Post-Publish Discovery, Instagram 3-Step Container Publish Flow, social_accounts Table (service-role only), SocialConnector Abstraction (lib/connectors/social/), token-refresh Workflow, WordPress Connector (lib/connectors/wordpress.ts) (+1 more)

### Community 80 - "extract.ts"
Cohesion: 0.25
Nodes (8): BY_EXT, BY_MIME, extractText(), htmlToText(), MAX_TEXT_CHARS, SourceType, sourceTypeFor(), tidyText()

### Community 81 - "budget.check.mjs"
Cohesion: 0.18
Nodes (10): blockedBot, ceoCredit, daily, life, monthly, now, okBot, policies (+2 more)

### Community 82 - "layout.tsx"
Cohesion: 0.24
Nodes (6): geist, geistMono, metadata, RootLayout(), unbounded, Spotlight()

### Community 83 - "three-office.tsx"
Cohesion: 0.20
Nodes (8): AnimatedBotRig, CablePulse, DESK_POSITIONS, DeskMeta, STATUS_META, MergedMarketingBot, three@^0.187.0, three

### Community 84 - "3.2 GEO (Generative Engine Optimization)"
Cohesion: 0.20
Nodes (10): 3.2 GEO (Generative Engine Optimization), 3.3 AEO (Answer Engine Optimization), 3. Detailed Design by Sub-Capability, A. Empirical GEO Scoring Rubric (Princeton / Georgia Tech KDD '24), A. Zero-Click Answer Blocks & Conversational Query Mapping, B. Entity Clarity & Knowledge Graph Anchoring, B. JSON-LD `Schema.org` Generation & Validation, C. `/llms.txt` and `/llms-full.txt` Specification & Validation (+2 more)

### Community 85 - "review.check.mjs"
Cohesion: 0.24
Nodes (7): 4.6 UI & Reporting (`lib/marketing/review.ts`, `lib/kpis/metrics.ts`, `app/`), empty, f, now, count(), marketingReviewFacts(), ReviewInput

### Community 86 - "04-campaign-management-and-analytics.md"
Cohesion: 0.27
Nodes (8): Campaign Lifecycle (lib/campaigns/flow.ts, workflows/campaign.ts), GA4 Data API v1 runReport Sync, GA4 Measurement Protocol CRM Events, KPI Intake (lib/kpis/ingest.ts), simulateKpiEffect (lib/world/simulate.ts), UTM Taxonomy & Auto-Tagging (lib/marketing/utm.ts), Meta Marketing API Version Lifecycle, Meta CAPI Connector & Event Deduplication

### Community 87 - "3. Capability 1: Direct Social Media Account Connections"
Cohesion: 0.22
Nodes (9): 3.1 LinkedIn Community Management / Posts API, 3.2 X (Twitter) API v2, 3.3 Instagram Graph API / Meta Pages API, 3.4 Unified `SocialConnector` Abstraction vs. MCP Server Approach, 3. Capability 1: Direct Social Media Account Connections, Idempotency & Metric Polling, escapeLittle(), PostResult (+1 more)

### Community 88 - "intelligence-bot.md"
Cohesion: 0.28
Nodes (5): Six Marketing Sub-Bots, Marketing Task Flow and Handoffs, intel_snapshots table, Intelligence Signal Tools, Competitor Analysis Procedure

### Community 89 - "3. Individual Bot / Agent Settings in Paperclip"
Cohesion: 0.22
Nodes (9): 3.1 Model & Adapter Selection, 3.2 System Instructions & Persona, 3.3 Tool & Capability Permissions ("Permitted vs. Installed"), 3.4 Budget & Cost Caps, 3.5 Heartbeat, Schedule & Run Policy, 3.6 Approval Gates, 3.7 Status, Pause, Kill Controls & Config Versioning, 3.8 Logs, Liveness & Run History (+1 more)

### Community 90 - "Intelligence Bot — Skill"
Cohesion: 0.22
Nodes (9): Competitor analysis (adapted from claude-seo's competitor workflow), From research to messaging, Intelligence Bot — Skill, Market signals (free sources, numbers computed by the tools), Ongoing monitoring, Output format for written answers, Standard procedures, Tools and when to use them (+1 more)

### Community 91 - "api/documents/route.ts"
Cohesion: 0.54
Nodes (7): DELETE(), DocumentSchema, fail(), firstBusinessId(), log(), POST(), PUT()

### Community 92 - "Intelligence Bot"
Cohesion: 0.25
Nodes (8): Data sources and how each tool uses them, Intelligence Bot, Keys, Original tools (`lib/tools/intelligence.ts`), Signal tools (`lib/tools/intelligence-signals.ts`), Storage, Tools, Verifying

### Community 93 - "Knowledge backend: local vector RAG + knowledge graph + CAG"
Cohesion: 0.29
Nodes (7): Backfill and reindex, Database (`supabase/migrations/20261214000000_knowledge_graph_rag.sql`), Files and caches, Knowledge backend: local vector RAG + knowledge graph + CAG, Limits, Scopes: who sees what, Troubleshooting

### Community 94 - "Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics)"
Cohesion: 0.29
Nodes (7): Knowledge Graph RAG (384-d, three scopes), Marketing Head (REGISTRY.marketing), Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics), Content & Creative Bot (creative), draft_lifecycle_email and 10% Holdout, Platform-Aware Social Copy (LinkedIn, X, Instagram, Reddit), Template Draft Tools (social, newsletter, press, community reply)

### Community 95 - "Review Focus"
Cohesion: 0.29
Nodes (7): Global Constraints, Phase 2: SEO / GEO / AEO, Multi-CMS Publishing & PDF/Word Export Plan, Review Focus, Task 1: SEO / GEO / AEO Migration, Lint & `/llms.txt`, Task 2: Multi-CMS Adapters (WordPress REST/MCP, Blogspot, Custom Webhook) & IndexNow, Task 3: Downloadable Blog Export (Word `.docx` & PDF), Task 4: Phase 2 Integration & Verification Gate

### Community 96 - "priority.ts"
Cohesion: 0.43
Nodes (5): sorted, priorityRank(), sortTasksByPriority(), TASK_PRIORITIES, TaskPriority

### Community 97 - "deliverables.ts"
Cohesion: 0.43
Nodes (6): DeliverableFile, DELIVERABLES_DIR, escapeHtml(), markdownToSimpleHtml(), safeSlug(), saveDeliverableFiles()

### Community 98 - "knowledge-rag.md"
Cohesion: 0.47
Nodes (5): Ingest Pipeline (extract, chunk, embed, graph), Knowledge Graph (kg_entities, kg_relations, kg_mentions), LightRAG (HKUDS), Hybrid Retrieval with RRF and Graph Expansion, Knowledge Scopes (company, dept, agent)

### Community 99 - "Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan"
Cohesion: 0.33
Nodes (5): Global Constraints, Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan, Review Focus, Task 1: Configure `.env.local` & Push Schema + Seed, Task 2: Phase 0 Unit, Build & Live Local Integration Gate

### Community 100 - "Review Focus"
Cohesion: 0.33
Nodes (6): Global Constraints, Phase 5: Free Direct Meta Business + Facebook Ads + CAPI & Fatigue Guardrails Plan, Review Focus, Task 1: Meta Ads Schema & Separate Paid Spend Cap (`adSpendBlockedReason`), Task 2: Extract Clean Meta Graph/Ads/CAPI Client & Fatigue Guardrails, Task 3: Phase 5 & Full-System Final Verification Gate

### Community 101 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 102 - "4. Detailed Design: Creative Engine (Visual Asset Generation)"
Cohesion: 0.40
Nodes (5): 4.1 Dual-Engine Routing Matrix, 4.2 Programmatic Template-Based Rendering, 4.3 Generative AI Image/Video APIs & Brand Guardrails, 4.4 Storage & Asset Lifecycle, 4. Detailed Design: Creative Engine (Visual Asset Generation)

### Community 103 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 105 - "Sales Department Spec"
Cohesion: 0.83
Nodes (4): Sales Department Spec, Sales Pipeline Stages and Exit Criteria, Sales Tables: contacts, deals, deal_stage_changes, score_lead tool

### Community 106 - "@huggingface/transformers"
Cohesion: 0.67
Nodes (3): Extractor, @huggingface/transformers@^4.3.2, @huggingface/transformers

## Knowledge Gaps
- **56 isolated node(s):** `RFC-9309`, `RFC-9309`, `RFC-9309`, `Dependency Graph Wakeups`, `Pipelines & Stage Automation` (+51 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 809 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `getSupabase` to `[id]/page.tsx`, `pipeline/page.tsx`, `department.ts`, `StoredProvider`, `CardContent`, `workspace.ts`, `flow.ts`, `retrieve.ts`, `app/page.tsx`, `1. Executive Overview & Real-World Benchmarks`, `getPrimaryBusiness`, `agents/executives.ts`, `planForObjective`, `llm-adapter.ts`, `mcp-connections.tsx`, `chat/route.ts`, `draft_seo_article`, `intake.ts`, `connections/test/route.ts`, `marketing.ts`, `tools/intelligence.ts`, `intelligence-signals.ts`, `check.ts`, `knowledge/ingest.ts`, `registry.ts`, `marketing/schemas.ts`, `B. `REGISTRY.marketing.tools` & Workflows Summary`, `checkPolicy`, `knowledge/documents/route.ts`, `unsubscribe.ts`, `graph.ts`, `assets/route.ts`, `Marketing Messaging House & Claims Library Module`, `api/documents/route.ts`?**
  _High betweenness centrality (0.325) - this node is a cross-community bridge._
- **What connects `RFC-9309`, `RFC-9309`, `RFC-9309` to the rest of the system?**
  _56 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `next` be split into smaller, more focused modules?**
  _Cohesion score 0.04531828601657556 - nodes in this community are weakly interconnected._
- **Why does `checkPolicy()` connect `checkPolicy` to `Badge`, `getSupabase`, `department.ts`, `flow.ts`, `1. Executive Overview & Real-World Benchmarks`, `draft_seo_article`, `marketing.ts`, `08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings`, `check.ts`, `validateClaims`, `01 — Product & Market Intelligence Specification`, `Autonomous AI Marketing & Growth Agent Implementation Plan`, `2026-12-07-repo-security-audit-and-extraction.md`, `B. `REGISTRY.marketing.tools` & Workflows Summary`, `05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration`, `07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint`, `4. How to Add This to Ai-CEO (Exact Integration Points)`, `06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline`, `3. Detailed Design for Each Sub-Capability`, `3. Capability 1: Direct Social Media Account Connections`, `Review Focus`, `Review Focus`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Should `[id]/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.04789915966386555 - nodes in this community are weakly interconnected._
- **Why does `Intelligence Bot` connect `Intelligence Bot` to `intelligence-bot.md`, `research.check.mjs`, `department.ts`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Should `Badge` be split into smaller, more focused modules?**
  _Cohesion score 0.06533646322378717 - nodes in this community are weakly interconnected._
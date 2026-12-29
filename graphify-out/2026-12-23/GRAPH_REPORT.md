# Graph Report - Ai-CEO  (2026-12-23)

## Corpus Check
- 410 files · ~303,684 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .ico 1, .css 1)

## Summary
- 3389 nodes · 8552 edges · 142 communities (116 shown, 26 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 493 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2c784d8e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- next
- [id]/page.tsx
- Badge
- PixelOffice.tsx
- pipeline/page.tsx
- agents/lessons.ts
- registry.ts
- storedProvider
- competitor-report.ts
- Planning and Execution Loop
- signals.check.mjs
- app/page.tsx
- draft_seo_article
- research.check.mjs
- budget.ts
- local-store.ts
- retrieve.ts
- Home
- intake.ts
- knowledge/ingest.ts
- agents/executives.ts
- planForObjective
- llm-adapter.ts
- mcp-connections.tsx
- agent-detail-page.tsx
- chat/route.ts
- marketing.ts
- Core obligations of Data Fiduciaries and Data Processors under India's DPDP Act, 2023 and DPDP Rules, 2025 (as applied to an ordinary startup)
- connections/test/route.ts
- marketing.ts
- tools/intelligence.ts
- Practical, Operational Implementation of DPDP Act 2023 + DPDP Rules 2025 for Indian Startups (ahead of 13 May 2027)
- server.ts
- signals-fetch.ts
- DPDP Act 2023 / DPDP Rules 2025: industry readiness, startup reaction, criticism and open legal questions (as of 12 Dec 2026)
- 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings
- workflows/intelligence.ts
- web-search.ts
- seo/seo.check.mjs
- components.json
- validateClaims
- tools/seo.ts
- knowledge-base.tsx
- marketing/schemas.ts
- checkPolicy
- deliverables/route.ts
- competitor-analysis.ts
- crawler.ts
- documents
- pricing.ts
- model-discovery.ts
- dependencies
- compilerOptions
- businesses
- DPDP Act 2023 / DPDP Rules 2025: Startup Exemptions, Significant Data Fiduciaries, Cross-Border Transfers and Other Exemptions (status as of 12 December 2026)
- 2026-12-07-marketing-growth-agent-plan.md
- campaigns/page.tsx
- Automated Content & Creative Engine Specification
- odi.check.mjs
- package.json
- DPDP Act 2023 / DPDP Rules 2025: Commencement Timeline, Enforcement Machinery and Penalties (as of 12 December 2026)
- 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration
- competitor.check.mjs
- 1. Executive Overview & Key Findings
- Paperclip Strong-Base & Dynamic Model Discovery Plan
- profile.ts
- budget.check.mjs
- unsubscribe.ts
- India's privacy law starts biting 13 May 2027
- 4. How to Add This to Ai-CEO (Exact Integration Points)
- 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline
- doc-format.check.mjs
- monitor/route.ts
- chat-threads.ts
- 04-campaign-management-and-analytics.md
- extract.ts
- Sales Department Spec
- knowledge-rag.md
- getSupabase
- SocialConnector Abstraction (lib/connectors/social/)
- knowledge.check.mjs
- bot-work-tab.tsx
- layout.tsx
- 20251123000000_init.sql
- AGENTS.md Project Guide
- getServiceSupabase
- assets/route.ts
- workspace.ts
- research.ts
- Open-Source Repository Security Audit & Feature Extraction Report
- Intelligence Bot — Skill
- Review Focus
- phase-0-local-supabase-baseline.md
- public.agent_chat_sessions
- rules.check.mjs
- doc-format.ts
- run-tool.mjs
- workflow
- proxy.ts
- phase-5-meta-ads-and-capi.md
- content_items
- scripts
- assertSignedOff
- pending-migrations-knowledge-2026-12-11.sql
- Dependency Graph Wakeups
- flow.ts
- 20261207000000_marketing_intelligence.sql
- Sales Pipeline
- api/documents/route.ts
- 20261207020000_budget_policies.sql
- three-office.tsx
- database/route.ts
- department.ts
- plan_seo_refresh
- 20261207010000_marketing_workspace.sql
- Intelligence Bot
- 20261124130000_publishing.sql
- mcp_servers
- .mcp.json
- claims_library_document_idx
- competitors_business_id_domain_key
- ref_node_assert

## God Nodes (most connected - your core abstractions)
1. `getSupabase()` - 273 edges
2. `next` - 101 edges
3. `Button()` - 76 edges
4. `getPrimaryBusiness()` - 72 edges
5. `Badge()` - 67 edges
6. `checkPolicy()` - 58 edges
7. `CardContent()` - 56 edges
8. `Card` - 53 edges
9. `CardHeader()` - 51 edges
10. `CardTitle()` - 51 edges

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

## Communities (142 total, 26 thin omitted)

### Community 0 - "next"
Cohesion: 0.06
Nodes (54): AgentChatWorkspace(), ChatThread, groupLabel(), shortWhen(), ApprovalButtons(), CampaignBriefForm(), EMPTY, Field() (+46 more)

### Community 1 - "[id]/page.tsx"
Cohesion: 0.04
Nodes (81): AgentPage(), dynamic, EVENT_WORDS, Finding, Recommendation, Report, SEVERITY, Stat() (+73 more)

### Community 2 - "Badge"
Cohesion: 0.06
Nodes (56): ConnectionsPage(), PipelinePage(), AgentChatPanel(), ChatMessage, Priority, PRIORITY_STYLE, SessionMeta, withLinks() (+48 more)

### Community 3 - "PixelOffice.tsx"
Cohesion: 0.07
Nodes (55): CHARACTER_APPEARANCES, CharacterAppearance, PALETTE, BLOCKED, CEO_TERMINAL, DESK_SEATS, findPath(), GRID_H (+47 more)

### Community 4 - "pipeline/page.tsx"
Cohesion: 0.06
Nodes (50): POST(), POST(), Contact, daysSince(), Deal, DealCard(), dynamic, LOST_OPTIONS (+42 more)

### Community 5 - "agents/lessons.ts"
Cohesion: 0.16
Nodes (22): real, rows, sim, evaluateTask(), insertOutcome(), ToolOutcome, asPredictedEffect(), isMissingColumn() (+14 more)

### Community 6 - "registry.ts"
Cohesion: 0.08
Nodes (22): AGENT_IDS, GovernanceSchema, PUT(), envName, POST(), ServerSchema, DepartmentId, REGISTRY (+14 more)

### Community 7 - "storedProvider"
Cohesion: 0.06
Nodes (32): GET(), Body, POST(), deptWithMcp(), AgentMcpTool, mcpToolsFor(), runMcpTool(), callTool() (+24 more)

### Community 8 - "competitor-report.ts"
Cohesion: 0.14
Nodes (20): detectSiteFeatures(), FEATURE_LABELS, featureGaps(), featureMatrixMarkdown(), onPageSeoChecks(), serpConsensus(), SiteProfile, brandFromDomain() (+12 more)

### Community 9 - "Planning and Execution Loop"
Cohesion: 0.08
Nodes (31): Campaigns Flow, Department Registry (lib/agents/registry.ts), Durable Workflows (Vercel workflow), Executives (CFO, COO, Chief of Staff), Marketing Intelligence Bot, Knowledge RAG + Graph + CAG, MCP Integration (lib/mcp), Planning and Execution Loop (+23 more)

### Community 10 - "signals.check.mjs"
Cohesion: 0.05
Nodes (51): ab, carried, cdx, daily, dd, gaps, gd, gh (+43 more)

### Community 11 - "app/page.tsx"
Cohesion: 0.08
Nodes (60): DataPage(), dynamic, dynamic, KnowledgePage(), EventTable(), TaskTable(), dynamic, RulesPage() (+52 more)

### Community 12 - "draft_seo_article"
Cohesion: 0.05
Nodes (35): Closed-Loop Marketing Lifecycle, Durable Publish Scheduler (workflows/publish.ts, planned), Real Analytics Replaces Simulation (GA4, GSC, Meta Insights), Four-Phase Implementation Roadmap, Claims Library (claims_library table), Competitor Monitoring (snapshots, pricing, SERP share), Firecrawl / DataForSEO / SerpApi Connectors (not built), Hybrid pgvector + tsvector RRF Search (k=60) (+27 more)

### Community 13 - "research.check.mjs"
Cohesion: 0.21
Nodes (12): classifyPageType(), PageSignals, PageType, clean(), collectSchemaTypes(), ExtractedPage, extractPage(), DetectedTech (+4 more)

### Community 14 - "budget.ts"
Cohesion: 0.12
Nodes (29): POST(), POST(), POST(), 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`), Per-Agent Chat & Priority-Wise Task Delegation Plan, Research Summary: Paperclip vs. Ai-CEO, Task 1: Database Migration (`agent_messages` + `tasks.priority` & `tasks.bot_id`), Task 2: Priority Ranking & Sub-Agent Routing (`lib/agents/priority.ts`, `ceo.ts`, `workflows/task-run.ts`, `department.ts`) (+21 more)

### Community 15 - "local-store.ts"
Cohesion: 0.16
Nodes (26): DELETE(), maskApiKey(), POST(), SecretUpsertSchema, Task 1: DB Migration & Local Store Session Support, appendLocalMessage(), chatKey(), createLocalSession() (+18 more)

### Community 16 - "retrieve.ts"
Cohesion: 0.10
Nodes (26): GET(), QuerySchema, CAG pack (`knowledgePack`), Pipeline, Retrieval (`retrieveKnowledge`), buildContext(), ContextChunk, ContextRelation (+18 more)

### Community 17 - "Home"
Cohesion: 0.06
Nodes (50): dynamic, MarketingDepartmentPage(), Home(), BotSettingsDrawer(), PUBLIC_SET, DepartmentHeader(), StatPill(), DepartmentSettings() (+42 more)

### Community 18 - "intake.ts"
Cohesion: 0.15
Nodes (12): POST(), POST(), 3.3 Performance Tracking via Google Analytics (GA4), A. Authentication & Credential Storage, B. GA4 Data API v1 (`runReport`) Design, C. GA4 Measurement Protocol (Server-Side CRM & Funnel Events), ingestKpis(), BatchSchema (+4 more)

### Community 19 - "knowledge/ingest.ts"
Cohesion: 0.17
Nodes (17): BodySchema, POST(), Older writers, scopeFromParams(), buildGraphForDocument(), buildGraphNow(), bumpEpoch(), corpusEpoch() (+9 more)

### Community 20 - "agents/executives.ts"
Cohesion: 0.10
Nodes (29): POST(), POST(), 4.6 UI & Reporting (`lib/marketing/review.ts`, `lib/kpis/metrics.ts`, `app/`), ago(), briefFacts(), Business, clip(), EXECUTIVE_ORDER (+21 more)

### Community 21 - "planForObjective"
Cohesion: 0.07
Nodes (43): BasicsSchema, PUT(), Ctx, GET(), POST(), SCORES, seoScores(), Body (+35 more)

### Community 22 - "llm-adapter.ts"
Cohesion: 0.12
Nodes (31): Prompt Caching & Automatic Session Rotation Implementation Plan, Task 2: Multi-Provider Prompt Caching & Cache Token Extraction, Task 4: Wire Into `/api/agents/[agentKey]/chat` & `AgentChatPanel` UI, callProviderPayload(), callProviderText(), consumeSseLines(), DEFAULT_MODEL_BY_PROVIDER, generateTextForAgent() (+23 more)

### Community 23 - "mcp-connections.tsx"
Cohesion: 0.15
Nodes (21): dynamic, AddMcpServerForm(), onSubmit(), Check(), DepartmentPicker(), EMPTY, Field(), McpServerItem() (+13 more)

### Community 24 - "agent-detail-page.tsx"
Cohesion: 0.08
Nodes (26): dynamic, MarketingAgentDetailRoute(), AGENT_OPTIONS, AgentAssetsPanel(), AgentNotification, AssetDocument, AssetMedia, DEPARTMENT_OPTIONS (+18 more)

### Community 25 - "chat/route.ts"
Cohesion: 0.12
Nodes (28): GET(), POST(), PostSchema, Task 3: Automatic Session Rotation & Chained Compaction (`lib/agents/session.ts`), isChatToolRefusal(), normalizeChatReply(), ResolvedAgentChat, withoutOrphanUserTurns() (+20 more)

### Community 26 - "marketing.ts"
Cohesion: 0.08
Nodes (41): 3.1 SEO (Search Engine Optimization), 3.2 GEO (Generative Engine Optimization), 3.3 AEO (Answer Engine Optimization), 3. Detailed Design by Sub-Capability, 4.2 REGISTRY Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), A. Buying-Intent Keyword Clustering & Cannibalization Guard, A. Empirical GEO Scoring Rubric (Princeton / Georgia Tech KDD '24), A. Zero-Click Answer Blocks & Conversational Query Mapping (+33 more)

### Community 27 - "Core obligations of Data Fiduciaries and Data Processors under India's DPDP Act, 2023 and DPDP Rules, 2025 (as applied to an ordinary startup)"
Cohesion: 0.05
Nodes (41): 1. Applicability, territorial scope (Sec 3) and key definitions (Sec 2), 2. Lawful grounds: consent (Sec 4, Sec 6) and "certain legitimate uses" (Sec 7), 3. Notice requirements (Sec 5 + Rule 3), 4. General obligations of the Data Fiduciary (Sec 8 + Rules 6, 7, 8, 9), 5. Data Processors: contracts and the fiduciary's liability, 6. Children's data and persons with disability (Sec 9 + Rules 10–12, Fourth Schedule), 7. Rights of Data Principals (Secs 11–14), response timelines (Rule 14) and duties of Data Principals (Sec 15), 8. Consent Managers (Sec 6(7)–(9), Rule 4, First Schedule) (+33 more)

### Community 28 - "connections/test/route.ts"
Cohesion: 0.12
Nodes (26): POST(), RequestSchema, GET(), POST(), POST(), TestConnectionSchema, URL_CONFIG_KEYS, verifyLivePlatform() (+18 more)

### Community 29 - "marketing.ts"
Cohesion: 0.08
Nodes (49): handleSaveAll(), onSubmit(), B. `REGISTRY.marketing.tools` & Workflows Summary, 1. Executive Overview & Real-World Benchmarks, 3.1 Grounding in the Messaging House & Claims Library (Zero-Hallucination Architecture), 3.3 Lifecycle Newsletters & Behavioral Nurture (`draft_newsletter`, `draft_lifecycle_email`), 3.4 Multi-Platform Social & Community Copy (`draft_social_post`, `draft_community_reply`), 3. Detailed Design: Automated Content Creation (+41 more)

### Community 30 - "tools/intelligence.ts"
Cohesion: 0.15
Nodes (11): competitorFactsForModel(), CompetitorInput, DraftGapsSchema, DraftMessagingSchema, generateFromResearch(), KPI_DRIVER_TYPES, logLlmCost(), ownWebsite() (+3 more)

### Community 31 - "Practical, Operational Implementation of DPDP Act 2023 + DPDP Rules 2025 for Indian Startups (ahead of 13 May 2027)"
Cohesion: 0.05
Nodes (36): 1. What do roadmaps and checklists from law firms, Big 4 and DSCI recommend, step by step?, 2. Product and engineering implications, 3. AI/ML specifics, 4. Sector overlaps (RBI, SEBI, IRDAI, ABDM, CERT-In, telecom), 5. Costs, timelines and privacy-tech vendors for small companies, 6. Key differences from GDPR that trip up GDPR-ready teams, 7. Impact on fundraising, M&A due diligence and B2B contracts, Cited Findings (+28 more)

### Community 32 - "server.ts"
Cohesion: 0.09
Nodes (37): clip(), companySituation(), Finding, latestReports(), Recommendation, DEPARTMENT_LIST, insertPlanTasks(), base (+29 more)

### Community 33 - "signals-fetch.ts"
Cohesion: 0.05
Nodes (70): communityByPlatform(), CommunityPost, engagement(), ENTITIES, HnHit, parseHnHits(), parseRedditListing(), RedditChild (+62 more)

### Community 34 - "DPDP Act 2023 / DPDP Rules 2025: industry readiness, startup reaction, criticism and open legal questions (as of 12 Dec 2026)"
Cohesion: 0.06
Nodes (31): 1. Readiness surveys and data (2025–2026), 2. Startup and industry-body asks, 3. Civil-society criticism and court challenges (status Dec 2026), 4. Ambiguities practitioners flag, 5. Expected enforcement posture of the Data Protection Board, 6. Notable 2026 incidents driving urgency, Cited Findings, Cited Findings (+23 more)

### Community 35 - "08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings"
Cohesion: 0.04
Nodes (46): Paperclip AgentCapsule & AgentStatusCapsule, BotSettingsDrawer vs BotInspectorDrawer, 64px Collapsible Sidebar Rail, deriveBotStatus (lib/marketing/bots.ts), Employee Room Pixel-Art Office (office-room.tsx), Paperclip OrgChart Pan/Zoom Canvas, Employees & Hierarchy Tab (org-hierarchy.tsx), Marketing Workspace Shell (workspace-shell.tsx) (+38 more)

### Community 36 - "workflows/intelligence.ts"
Cohesion: 0.16
Nodes (22): bareDomain(), many, partial, plan, s, dataProblems(), isCurrentLoop(), isPlaceholderName() (+14 more)

### Community 37 - "web-search.ts"
Cohesion: 0.06
Nodes (64): register(), claudeBinary(), cliError(), execFileAsync, generateJson(), generateText(), runClaude(), TokenUsage (+56 more)

### Community 38 - "seo/seo.check.mjs"
Cohesion: 0.07
Nodes (40): clean(), Heading, isQuestion(), PageFacts, PageLink, parsePage(), typesIn(), words() (+32 more)

### Community 39 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 40 - "validateClaims"
Cohesion: 0.06
Nodes (39): Autonomous AI Marketing & Growth Agent Implementation Plan, Global Constraints, Open-Source Repository Selection & Integration Strategy, Phase 0: Environment, Supabase & Baseline Verification, Phase 1: Product & Market Intelligence + Claims Grounding, Phase 3: Content & Visual Creative Engine, Phase 5: Paid Acquisition (Meta Ads Manager + CAPI), Review Focus (+31 more)

### Community 41 - "tools/seo.ts"
Cohesion: 0.05
Nodes (45): AI_CRAWLERS, auditSite(), diffPage(), Drift, duplicates(), Issue, ORDER, PageSnapshot (+37 more)

### Community 42 - "knowledge-base.tsx"
Cohesion: 0.12
Nodes (16): formatBytes(), GraphEntity, GraphRelation, IndexStatus, KbDocument, KINDS, KnowledgeBase(), reindex() (+8 more)

### Community 43 - "marketing/schemas.ts"
Cohesion: 0.13
Nodes (22): PATCH(), POST(), ApproveSchema, POST(), CreateWithMediaSchema, MediaUrlSchema, normalizeMediaPayload(), PATCH() (+14 more)

### Community 44 - "checkPolicy"
Cohesion: 0.06
Nodes (38): 1. Purpose & Core Design Invariants, 2. Specification Index, 3. How Everything Works Together in Marketing, 4. Consolidated `Ai-CEO` Integration Blueprint, 5. Recommended Phased Implementation Roadmap, A. Database Schema Additions (`supabase/migrations/`), Autonomous AI Marketing & Growth Agent — Master Architecture & Summary, 01 — Product & Market Intelligence Specification (+30 more)

### Community 45 - "deliverables/route.ts"
Cohesion: 0.27
Nodes (13): CreateSchema, GET(), POST(), CONTENT_TYPE, DeliverableFile, DELIVERABLES_DIR, downloadUrl(), readDeliverableFile() (+5 more)

### Community 46 - "competitor-analysis.ts"
Cohesion: 0.17
Nodes (14): AI_PATTERNS, discoverCompetitors(), EXCLUDED_DOMAINS, EXCLUDED_PATH_PARTS, EXCLUDED_TLD_SUFFIXES, exclusionReason(), FILLER_PHRASES, hostOf() (+6 more)

### Community 47 - "crawler.ts"
Cohesion: 0.08
Nodes (46): Limits, terms of use and honesty rules, crawlOne(), crawlWebsite(), detectChallengePage(), discoverSitemapPages(), loadRobots(), parseSitemapXml(), prioritizeSitemapUrls() (+38 more)

### Community 48 - "documents"
Cohesion: 0.10
Nodes (31): documents_dept_idx, document_chunks_scope_idx, document_chunks_vec_idx, search_documents_hybrid(), search_knowledge_chunks(), documents, documents_business_idx, documents_fts_idx (+23 more)

### Community 49 - "pricing.ts"
Cohesion: 0.17
Nodes (20): AMOUNT, CLEAN(), currencyCode(), dedupePlans(), diffPricing(), dropComparisonEchoes(), extractPricesFromText(), extractPricing() (+12 more)

### Community 50 - "model-discovery.ts"
Cohesion: 0.12
Nodes (23): DiscoverSchema, POST(), chatUrlFor(), POST(), TestSchema, buildDiscoveryHeaders(), buildDiscoveryUrls(), cache (+15 more)

### Community 51 - "dependencies"
Cohesion: 0.09
Nodes (22): Extractor, dependencies, @base-ui/react@^1.9.0, cn@^0.5.2, @huggingface/transformers@^4.3.2, lucide-react@^1.78.0, motion@^14.14.0, next@16.4.6 (+14 more)

### Community 52 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 53 - "businesses"
Cohesion: 0.11
Nodes (30): bot_secrets, budget_incidents, budget_incidents_biz_idx, budget_policies, budget_policies_biz_idx, claims_library, claims_library_biz_idx, competitor_snapshots (+22 more)

### Community 54 - "DPDP Act 2023 / DPDP Rules 2025: Startup Exemptions, Significant Data Fiduciaries, Cross-Border Transfers and Other Exemptions (status as of 12 December 2026)"
Cohesion: 0.06
Nodes (31): 1. Section 17(3) startup exemption: has it been notified, who counts as a "startup", and what has government/industry said?, 2. Other Section 17 exemptions (legal claims, courts, offences, foreign-contract outsourcing, M&A, loan defaults, research/archiving), 3. Significant Data Fiduciaries (s.10 + Rule 13): criteria, obligations, localisation power, and notification status, 4. Cross-border transfers (s.16 + Rule 15) and sectoral localisation, 5. Government data processing exemptions (s.17(2)(a), s.17(4), Rule 5) - brief, 6. Practical implications for a startup using AWS/GCP/Azure, OpenAI/Anthropic APIs, or offshore support vendors, Cited Findings, Cited Findings (+23 more)

### Community 55 - "2026-12-07-marketing-growth-agent-plan.md"
Cohesion: 0.08
Nodes (25): Knowledge Graph RAG (384-d, three scopes), Marketing Head (REGISTRY.marketing), Six Marketing Sub-Bots (intel, seo, creative, scheduler, publisher, analytics), Content & Creative Bot (creative), draft_lifecycle_email and 10% Holdout, Platform-Aware Social Copy (LinkedIn, X, Instagram, Reddit), Template Draft Tools (social, newsletter, press, community reply), Multi-CMS Adapters (WordPress, Ghost, Webflow, MDX) (+17 more)

### Community 56 - "campaigns/page.tsx"
Cohesion: 0.22
Nodes (13): Brief(), Campaign, CampaignsPage(), day(), dynamic, fmt(), label(), Stat() (+5 more)

### Community 57 - "Automated Content & Creative Engine Specification"
Cohesion: 0.14
Nodes (14): 2. Target Architecture & End-to-End Pipeline, 4.1 Dual-Engine Routing Matrix, 4.2 Programmatic Template-Based Rendering, 4.3 Generative AI Image/Video APIs & Brand Guardrails, 4.4 Storage & Asset Lifecycle, 4. Detailed Design: Creative Engine (Visual Asset Generation), 5.1 Postgres Schema Extensions (`supabase/migrations/`), 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`) (+6 more)

### Community 58 - "odi.check.mjs"
Cohesion: 0.23
Nodes (11): contentSha256(), hasContentChanged(), h1, h2, ranked, clamp10(), MarketGapInput, odiScore() (+3 more)

### Community 59 - "package.json"
Cohesion: 0.12
Nodes (21): eslintConfig, devDependencies, eslint@^9, eslint-config-next@16.4.6, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19 (+13 more)

### Community 60 - "DPDP Act 2023 / DPDP Rules 2025: Commencement Timeline, Enforcement Machinery and Penalties (as of 12 December 2026)"
Cohesion: 0.06
Nodes (31): 1. Notification of the Rules and the three-phase commencement (Nov 2025, Nov 2026, May 2027), 2. Changes to the timeline in 2026 (proposals vs enacted), consultations and Consent Manager status, 3. Data Protection Board of India: constitution, appointments, procedure and powers, 4. Penalty regime (Sec 33 and the Schedule), 5. Related amendments: Sec 44(2) (IT Act Sec 43A and the SPDI Rules) and Sec 44(3) (RTI Act Sec 8(1)(j)), 6. Enforcement actions, Board orders or guidance so far (to December 2026), Cited Findings, Cited Findings (+23 more)

### Community 61 - "05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration"
Cohesion: 0.07
Nodes (27): 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration, 1.1 Strategic Role in Ai-CEO, 1.2 Empirical Industry Benchmarks (2025–2026), 1.3 Meta Marketing API Version Lifecycle (2025–2026), 1. Executive Overview & Real-World Benchmarks, 2.1 End-to-End Architecture Flowchart, 2.2 Sequence Diagram: Draft -> Gate -> Launch & CAPI Deduplication, 2. Target Architecture & End-to-End Pipeline (+19 more)

### Community 62 - "competitor.check.mjs"
Cohesion: 0.18
Nodes (11): contentQuality, countSyllables(), fleschReadingEase(), base, d, fre, gaps, own (+3 more)

### Community 63 - "1. Executive Overview & Key Findings"
Cohesion: 0.67
Nodes (3): 1.1 What Paperclip (`ultron`) Actually Implements, 1.2 Industry Benchmarks & Best Practices (2025–2026), 1. Executive Overview & Key Findings

### Community 64 - "Paperclip Strong-Base & Dynamic Model Discovery Plan"
Cohesion: 0.08
Nodes (29): Standalone Marketing Department Workspace Plan, Collaboration & Feedback Loop tab (handoffs), MARKETING_BOTS canonical six bots (lib/marketing/bots.ts), Office Room and BotSettingsDrawer, Planner & Scheduler (@ilamy/calendar tab), WorkspaceShell 5-tab standalone route (/departments/marketing), marketing_department_settings / marketing_bot_configs / marketing_handoffs tables, kcsujeet/ilamy-calendar (MIT, PASS) (+21 more)

### Community 65 - "profile.ts"
Cohesion: 0.19
Nodes (17): CompanyPage(), dynamic, amount, brief, ok, companyBrief(), isBlank(), parseProfile() (+9 more)

### Community 66 - "budget.check.mjs"
Cohesion: 0.18
Nodes (10): blockedBot, ceoCredit, daily, life, monthly, now, okBot, policies (+2 more)

### Community 67 - "unsubscribe.ts"
Cohesion: 0.27
Nodes (11): GET(), page(), POST(), unsubscribe(), subs, token, newsletterRecipients(), norm() (+3 more)

### Community 68 - "India's privacy law starts biting 13 May 2027"
Cohesion: 0.11
Nodes (18): A five-month plan to be ready by 12 May 2027, Breach reporting: two clocks under DPDP, plus CERT-In, Children's data, Conclusion, Consent is the default, and there is no "legitimate interests" escape hatch, Constitutional challenges, Costs, India's privacy law starts biting 13 May 2027 (+10 more)

### Community 69 - "4. How to Add This to Ai-CEO (Exact Integration Points)"
Cohesion: 0.14
Nodes (14): 1.1 Empirical Industry Benchmarks (2025–2026), 1. Executive Overview & 2025–2026 Empirical Benchmarks, 2.1 Unified SEO + GEO + AEO Pipeline, 2.2 Publish Gate & Approval Sequence, 2. Target Architecture & End-to-End Pipeline, 4.1 Postgres / Supabase Schema (`supabase/migrations/`), 4.3 Policy Engine & Publish Gate (`lib/policy/check.ts`, `lib/marketing/seo.ts`), 4.4 Durable Workflows (`workflows/seo-sync.ts`) (+6 more)

### Community 70 - "06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline"
Cohesion: 0.10
Nodes (20): 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline, 1.1 Real-World Industry Benchmarks & Platform Shifts (2025–2026), 1. Executive Overview & Empirical Benchmarks (2025–2026), 2.1 Social Media OAuth, Scheduling & Publishing Flow, 2.2 Automated Blog Generation & Multi-CMS Publishing Pipeline, 2. Target Architecture & End-to-End Pipelines, 3.1 LinkedIn Community Management / Posts API, 3.2 X (Twitter) API v2 (+12 more)

### Community 71 - "doc-format.check.mjs"
Cohesion: 0.14
Nodes (10): dir, file, dir, home, html, botSkill(), cache, isFile() (+2 more)

### Community 72 - "monitor/route.ts"
Cohesion: 0.33
Nodes (9): DELETE(), GET(), latestEvent(), POST(), setState(), MONITOR_INTERVAL, MONITOR_STATE_EVENT, intelligenceMonitorLoop() (+1 more)

### Community 73 - "chat-threads.ts"
Cohesion: 0.23
Nodes (16): GET(), POST(), PostSchema, ChatThread, closeOpenSessions(), groupIntoThreads(), LEGACY_THREAD_ID, listChatThreads() (+8 more)

### Community 74 - "04-campaign-management-and-analytics.md"
Cohesion: 0.36
Nodes (6): Campaign Lifecycle (lib/campaigns/flow.ts, workflows/campaign.ts), GA4 Data API v1 runReport Sync, GA4 Measurement Protocol CRM Events, KPI Intake (lib/kpis/ingest.ts), simulateKpiEffect (lib/world/simulate.ts), UTM Taxonomy & Auto-Tagging (lib/marketing/utm.ts)

### Community 75 - "extract.ts"
Cohesion: 0.10
Nodes (25): bad(), DELETE(), DocResult, FieldsSchema, GET(), JsonSchema, optional(), POST() (+17 more)

### Community 76 - "Sales Department Spec"
Cohesion: 0.19
Nodes (14): Marketing Department Spec, Campaign System, Claims Library, Growth Department (planned), Launch Tiers, Messaging House, Six Marketing Sub-Bots, Sales Department Spec (+6 more)

### Community 77 - "knowledge-rag.md"
Cohesion: 0.14
Nodes (14): API, Backfill and reindex, Database (`supabase/migrations/20261214000000_knowledge_graph_rag.sql`), Delete a document, Files and caches, Graph, Knowledge backend: local vector RAG + knowledge graph + CAG, Limits (+6 more)

### Community 78 - "getSupabase"
Cohesion: 0.08
Nodes (43): DELETE(), GET(), POST(), POST(), GET(), DELETE(), firstBusinessId(), POST() (+35 more)

### Community 79 - "SocialConnector Abstraction (lib/connectors/social/)"
Cohesion: 0.08
Nodes (22): Frequency Capping & Send Windows, Publish Gate (lib/policy/check.ts), scheduledPublishWorkflow (workflows/publish.ts), adSpendBlockedReason (lib/policy/budget.ts), Meta BUC Rate Limits & Header Backoff, Meta Marketing API Version Lifecycle, launch_meta_campaign Registry Tool, Meta Ads Connector (lib/connectors/meta-ads.ts) (+14 more)

### Community 80 - "knowledge.check.mjs"
Cohesion: 0.10
Nodes (25): ResolvedAgentModel, groupChunks(), mergeDescription(), EMBED_DIM, EMBED_MODEL, embedQuery(), embedTexts(), g (+17 more)

### Community 81 - "bot-work-tab.tsx"
Cohesion: 0.12
Nodes (22): ago(), BotWorkTab(), run(), Company, Field(), isLive(), Notice(), Overview (+14 more)

### Community 82 - "layout.tsx"
Cohesion: 0.24
Nodes (6): geist, geistMono, metadata, RootLayout(), unbounded, Spotlight()

### Community 83 - "20251123000000_init.sql"
Cohesion: 0.14
Nodes (16): events, events_business_id_created_at_idx, kpi_snapshots, kpi_snapshots_business_metric_ts_idx, lessons, objectives, outcomes, policies (+8 more)

### Community 84 - "AGENTS.md Project Guide"
Cohesion: 0.14
Nodes (17): AGENTS.md Project Guide, Claude CLI Agent Runtime (claude-cli.ts), Graphify Knowledge Graph (graphify-out), LLM Adapter (per-agent provider routing), DESIGN.md Ember Design System, Ingest Pipeline (extract, chunk, embed, graph), Knowledge Graph (kg_entities, kg_relations, kg_mentions), LightRAG (HKUDS) (+9 more)

### Community 85 - "getServiceSupabase"
Cohesion: 0.13
Nodes (31): GET(), loadSecretMeta(), PATCH(), SecretMeta, DELETE(), maskApiKey(), POST(), SecretUpsertSchema (+23 more)

### Community 86 - "assets/route.ts"
Cohesion: 0.38
Nodes (6): AgentNotification, AssetDocument, AssetMedia, GET(), inferBotKeyFromText(), listDeliverables()

### Community 87 - "workspace.ts"
Cohesion: 0.19
Nodes (16): listLocalSecrets(), BotDeskAnimation, BotModelTier, BotWorkStatus, seo, DEFAULT_CHANNEL_CAPS, deriveBotStatus(), isBotTask() (+8 more)

### Community 88 - "research.ts"
Cohesion: 0.07
Nodes (49): buildKeywordUniverse(), classifyIntent(), expansionQueries(), headTerm(), KeywordCluster, KeywordIntent, KeywordRow, normalizeKeyword() (+41 more)

### Community 89 - "Open-Source Repository Security Audit & Feature Extraction Report"
Cohesion: 0.33
Nodes (6): 1. Executive Selection (Only the Repos We Need), 2. Static Security Audit Findings, 3. Exact Feature Extraction Blueprint, A. From `kcsujeet/ilamy-calendar` → `Ai-CEO` (`/calendar`), B. From `oliverames/meta-mcp-server` → `Ai-CEO` (`lib/connectors/meta/`), Open-Source Repository Security Audit & Feature Extraction Report

### Community 90 - "Intelligence Bot — Skill"
Cohesion: 0.12
Nodes (13): Marketing Task Flow and Handoffs, intel_snapshots table, Intelligence Signal Tools, Competitor analysis (adapted from claude-seo's competitor workflow), Competitor Analysis Procedure, From research to messaging, Intelligence Bot — Skill, Market signals (free sources, numbers computed by the tools) (+5 more)

### Community 91 - "Review Focus"
Cohesion: 0.29
Nodes (7): Global Constraints, Phase 2: SEO / GEO / AEO, Multi-CMS Publishing & PDF/Word Export Plan, Review Focus, Task 1: SEO / GEO / AEO Migration, Lint & `/llms.txt`, Task 2: Multi-CMS Adapters (WordPress REST/MCP, Blogspot, Custom Webhook) & IndexNow, Task 3: Downloadable Blog Export (Word `.docx` & PDF), Task 4: Phase 2 Integration & Verification Gate

### Community 92 - "phase-0-local-supabase-baseline.md"
Cohesion: 0.40
Nodes (5): Global Constraints, Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan, Review Focus, Task 1: Configure `.env.local` & Push Schema + Seed, Task 2: Phase 0 Unit, Build & Live Local Integration Gate

### Community 93 - "public.agent_chat_sessions"
Cohesion: 0.13
Nodes (14): agent_chat_sessions_lookup_idx, agent_chat_sessions_one_active_idx, agent_messages_lookup_idx, agent_messages_session_idx, public.agent_chat_sessions, public.agent_messages, tasks_status_priority_created_idx, agent_messages_lookup_idx (+6 more)

### Community 94 - "rules.check.mjs"
Cohesion: 0.14
Nodes (19): Phase 4: Open-Source Calendar, Social Planner, Durable Scheduler & GA4, Task 10: Durable Post Scheduler & Frequency Cap Engine, Task 11: Direct Social Connectors (LinkedIn, X, Instagram) + Optional Postiz MCP Sidecar, Task 9: Embed `kcsujeet/ilamy-calendar` & UTM Taxonomy, NEXT_STATUS, bannedPhrasesIn(), act(), custom (+11 more)

### Community 95 - "doc-format.ts"
Cohesion: 0.60
Nodes (5): cells(), DOC_LABEL, esc(), inline(), markdownToHtml()

### Community 96 - "run-tool.mjs"
Cohesion: 0.33
Nodes (3): args, queue, showData

### Community 97 - "workflow"
Cohesion: 0.50
Nodes (3): nextConfig, workflow@^5.8.0, workflow

### Community 100 - "phase-5-meta-ads-and-capi.md"
Cohesion: 0.18
Nodes (11): Hierarchical budget_policies and budget_incidents (company->department->bot), Meta Ads, CAPI and adSpendBlockedReason / evaluateAdFatigue, oliverames/meta-mcp-server (MIT, extract selected modules), Per-bot budget enforcement (spendBlockedReason botId), evaluateAdFatigue learning-phase guardrail, Global Constraints, Phase 5: Free Direct Meta Business + Facebook Ads + CAPI & Fatigue Guardrails Plan, Review Focus (+3 more)

### Community 101 - "content_items"
Cohesion: 0.18
Nodes (13): content_items_sched_idx, team_members, team_members_business_idx, campaigns, campaigns_business_idx, content_items, content_items_business_idx, contacts (+5 more)

### Community 103 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, dev:fresh, lint, start

### Community 104 - "assertSignedOff"
Cohesion: 0.09
Nodes (26): 3.2 Automated Post Scheduling, 3. Detailed Design for Each Sub-Capability, 4.1 Postgres Schema (`supabase/migrations/`), 4.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), 4.3 Policy Engine & Publish Gate (`lib/policy/`), 4.4 Durable Workflows (`workflows/`), 4.5 Connectors & API Routes (`lib/connectors/`, `app/api/`), 4.6 UI Pages (`app/`) (+18 more)

### Community 105 - "pending-migrations-knowledge-2026-12-11.sql"
Cohesion: 0.23
Nodes (15): documents_scope_idx, intel_snapshots, intel_snapshots_lookup_idx, kg_entities, kg_entities_rank_idx, kg_entities_vec_idx, kg_mentions, kg_mentions_chunk_idx (+7 more)

### Community 108 - "flow.ts"
Cohesion: 0.11
Nodes (35): POST(), POST(), Step-by-Step Marketing Lifecycle, 2. Target Architecture & End-to-End Pipeline, 6. Phased Implementation Roadmap (MVP → Production), D. Replacing `lib/world/simulate.ts` with Real GA4 → `kpi_snapshots` Ingestion, Durable Publish & GA4 Attribution Sequence, End-to-End Architecture Flowchart (+27 more)

### Community 110 - "20261207000000_marketing_intelligence.sql"
Cohesion: 0.22
Nodes (14): claims_library, claims_library_biz_idx, competitor_snapshots, competitor_snapshots_idx, competitors, document_chunks, document_chunks_biz_idx, document_chunks_fts_idx (+6 more)

### Community 113 - "api/documents/route.ts"
Cohesion: 0.35
Nodes (10): DELETE(), DocumentSchema, fail(), firstBusinessId(), log(), POST(), PUT(), DELETE() (+2 more)

### Community 117 - "20261207020000_budget_policies.sql"
Cohesion: 0.24
Nodes (8): reports, reports_business_agent_created_idx, budget_incidents, budget_incidents_biz_idx, budget_policies, budget_policies_biz_idx, intel_snapshots, intel_snapshots_lookup_idx

### Community 119 - "three-office.tsx"
Cohesion: 0.22
Nodes (7): AnimatedBotRig, CablePulse, DESK_POSITIONS, DeskMeta, STATUS_META, three@^0.187.0, three

### Community 121 - "database/route.ts"
Cohesion: 0.19
Nodes (12): GET(), POST(), blocksOf(), chunkDocument, chunkText(), hardSplit(), tailOf(), chunks (+4 more)

### Community 122 - "department.ts"
Cohesion: 0.09
Nodes (41): POST(), POST(), End-to-end flow, Intelligence Bot, Verifying, Global Constraints, Paperclip Strong-Base & Dynamic Model Discovery Implementation Plan, Paperclip vs. Ai-CEO Gap Summary (+33 more)

### Community 124 - "plan_seo_refresh"
Cohesion: 0.09
Nodes (22): SEO / GEO / AEO Bot, Phase 2: Search & AI Visibility (SEO, GEO, AEO) & CMS Pipeline, Task 5: SEO / GEO / AEO Lint, JSON-LD & `/llms.txt`, Task 6: Multi-CMS Publishing (WordPress REST/MCP, Blogger/Blogspot, Custom Webhook) & IndexNow, Task 6B: Downloadable Blog Export (Word `.docx` & PDF), Done means, SEO toolset, The prompt (+14 more)

### Community 127 - "20261207010000_marketing_workspace.sql"
Cohesion: 0.40
Nodes (5): content_items_sched_idx, marketing_bot_configs, marketing_department_settings, marketing_handoffs, marketing_handoffs_biz_idx

### Community 128 - "Intelligence Bot"
Cohesion: 0.33
Nodes (6): Data sources and how each tool uses them, Keys, Original tools (`lib/tools/intelligence.ts`), Signal tools (`lib/tools/intelligence-signals.ts`), Storage, Tools

### Community 130 - "20261124130000_publishing.sql"
Cohesion: 0.60
Nodes (4): email_subscribers, email_subscribers_business_email_idx, email_suppressions, email_suppressions_business_email_idx

### Community 131 - "mcp_servers"
Cohesion: 0.50
Nodes (3): mcp_servers, mcp_tools, mcp_oauth

### Community 135 - "ref_node_assert"
Cohesion: 0.14
Nodes (9): all, events, sales, today, base, ObjectiveInput, parseObjectiveInput(), csv (+1 more)

## Knowledge Gaps
- **56 isolated node(s):** `RFC-9309`, `RFC-9309`, `RFC-9309`, `Dependency Graph Wakeups`, `Pipelines & Stage Automation` (+51 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1167 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `getSupabase` to `[id]/page.tsx`, `Badge`, `pipeline/page.tsx`, `agents/lessons.ts`, `registry.ts`, `storedProvider`, `app/page.tsx`, `budget.ts`, `retrieve.ts`, `Home`, `intake.ts`, `knowledge/ingest.ts`, `agents/executives.ts`, `planForObjective`, `llm-adapter.ts`, `mcp-connections.tsx`, `chat/route.ts`, `marketing.ts`, `connections/test/route.ts`, `marketing.ts`, `tools/intelligence.ts`, `server.ts`, `signals-fetch.ts`, `workflows/intelligence.ts`, `tools/seo.ts`, `marketing/schemas.ts`, `checkPolicy`, `deliverables/route.ts`, `campaigns/page.tsx`, `odi.check.mjs`, `profile.ts`, `unsubscribe.ts`, `monitor/route.ts`, `chat-threads.ts`, `extract.ts`, `knowledge.check.mjs`, `getServiceSupabase`, `assets/route.ts`, `workspace.ts`, `rules.check.mjs`, `assertSignedOff`, `flow.ts`, `api/documents/route.ts`, `database/route.ts`, `department.ts`, `plan_seo_refresh`?**
  _High betweenness centrality (0.251) - this node is a cross-community bridge._
- **What connects `RFC-9309`, `RFC-9309`, `RFC-9309` to the rest of the system?**
  _56 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `next` be split into smaller, more focused modules?**
  _Cohesion score 0.061416397296503084 - nodes in this community are weakly interconnected._
- **Why does `checkPolicy()` connect `checkPolicy` to `storedProvider`, `app/page.tsx`, `budget.ts`, `Home`, `marketing.ts`, `marketing.ts`, `08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings`, `seo/seo.check.mjs`, `validateClaims`, `Automated Content & Creative Engine Specification`, `05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration`, `profile.ts`, `4. How to Add This to Ai-CEO (Exact Integration Points)`, `06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline`, `getSupabase`, `Open-Source Repository Security Audit & Feature Extraction Report`, `Review Focus`, `rules.check.mjs`, `phase-5-meta-ads-and-capi.md`, `assertSignedOff`, `flow.ts`, `department.ts`, `plan_seo_refresh`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `[id]/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.040768782760629 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `[id]/page.tsx`, `Badge`, `pipeline/page.tsx`, `registry.ts`, `storedProvider`, `app/page.tsx`, `budget.ts`, `local-store.ts`, `retrieve.ts`, `Home`, `intake.ts`, `knowledge/ingest.ts`, `agents/executives.ts`, `planForObjective`, `mcp-connections.tsx`, `agent-detail-page.tsx`, `chat/route.ts`, `connections/test/route.ts`, `marketing/schemas.ts`, `deliverables/route.ts`, `model-discovery.ts`, `dependencies`, `campaigns/page.tsx`, `package.json`, `monitor/route.ts`, `chat-threads.ts`, `extract.ts`, `getSupabase`, `bot-work-tab.tsx`, `layout.tsx`, `getServiceSupabase`, `assets/route.ts`, `workflow`, `proxy.ts`, `flow.ts`, `api/documents/route.ts`, `database/route.ts`, `department.ts`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Badge` be split into smaller, more focused modules?**
  _Cohesion score 0.06414565826330532 - nodes in this community are weakly interconnected._
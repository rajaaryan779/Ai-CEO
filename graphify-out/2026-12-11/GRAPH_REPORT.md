# Graph Report - Ai-CEO  (2026-12-11)

## Corpus Check
- 333 files · ~219,598 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .ico 1, .css 1)

## Summary
- 2265 nodes · 6105 edges · 105 communities (94 shown, 11 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 403 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a9be90d3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- pipeline/page.tsx
- profile.ts
- workspace-shell.tsx
- PixelOffice.tsx
- Badge
- [id]/page.tsx
- getSupabase
- model-discovery.ts
- AGENTS.md Canonical AI Project Guide
- chat/route.ts
- llm-adapter.ts
- workspace.ts
- storedProvider
- Button
- rules/page.tsx
- workspace.ts
- app/page.tsx
- task-run.ts
- local-store.ts
- rules-forms.tsx
- deliverables.ts
- marketing.ts
- budget.ts
- Article
- agent-detail-page.tsx
- validateClaims
- intake.ts
- components.json
- department.ts
- claude-cli.ts
- intelligence-signals.ts
- department.ts
- mcp-connections.tsx
- checkPolicy
- compilerOptions
- publish_article
- checkPolicy
- agents/executives.ts
- B. `REGISTRY.marketing.tools` & Workflows Summary
- package.json
- dependencies
- knowledge-forms.tsx
- Autonomous AI Marketing & Growth Agent Implementation Plan
- 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline
- competitor-analysis.ts
- campaignReadout
- unsubscribe.ts
- pipeline-forms.tsx
- kpi-intake.tsx
- research.check.mjs
- flow.ts
- signals.check.mjs
- web-search.ts
- signals-fetch.ts
- 2026-12-07-marketing-growth-agent-plan.md
- 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration
- CardHeader
- graph.ts
- layout.tsx
- campaign-forms.tsx
- model-discovery.ts
- knowledge.check.mjs
- 08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings
- tools/intelligence.ts
- three-office.tsx
- odi.check.mjs
- org-map.tsx
- pricing.ts
- workflow
- Marketing Messaging House & Claims Library Module
- Campaign Approval, Mid-Point & Readout Loop Module
- knowledge/ingest.ts
- send
- Label
- ConnectorsTab
- spendBlockedReason
- url-safety.ts
- hiring.ts
- input.tsx
- Intelligence Bot — Skill
- site-changes.ts
- extract.ts
- Knowledge backend: local vector RAG + knowledge graph + CAG
- keywords.ts
- eslint.config.mjs
- ref_node_assert
- resolveApproval
- intelligence/community.ts
- agent-credentials-card.tsx
- chunk.ts
- scripts
- Intelligence Bot
- 3.2 Automated Post Scheduling
- Sales 6-Stage Evidence Pipeline
- recommendations.ts
- Review Focus
- assets/route.ts
- Knowledge base UI
- linkedom
- mammoth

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
- `Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots` --references--> `AgentChatPanel()`  [INFERRED]
  docs/superpowers/plans/2026-12-11-agent-chat-and-priority-delegation.md → components/agent-chat-panel.tsx
- `3.2 Department / Org Hierarchy Views` --references--> `AgentIcon()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/agent-chip.tsx
- `Task 3: Lively 3D Isometric Pixel-Styled Marketing Office (`three` MIT)` --references--> `OfficeRoom()`  [INFERRED]
  docs/superpowers/plans/2026-12-10-lively-office-separate-agent-window-and-real-connectors.md → components/marketing/office-room.tsx
- `2. Target Architecture & End-to-End Pipeline` --references--> `RealtimeRefresher()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/realtime-refresher.tsx
- `3.4 Tech Stack Comparison (Paperclip vs. Ai-CEO)` --references--> `RealtimeRefresher()`  [INFERRED]
  docs/marketing-growth/07-paperclip-office-and-agent-ui.md → components/realtime-refresher.tsx

## Import Cycles
- None detected.

## Communities (105 total, 11 thin omitted)

### Community 0 - "pipeline/page.tsx"
Cohesion: 0.06
Nodes (48): POST(), POST(), DepartmentId, REGISTRY, ToolCtx, ToolFn, ToolResult, addContact() (+40 more)

### Community 1 - "profile.ts"
Cohesion: 0.18
Nodes (16): CompanyPage(), dynamic, amount, brief, ok, companyBrief(), isBlank(), parseProfile() (+8 more)

### Community 2 - "workspace-shell.tsx"
Cohesion: 0.08
Nodes (40): BotSettingsDrawer(), PUBLIC_SET, CollabLoop(), DepartmentHeader(), StatPill(), DepartmentSettings(), BotNode, BOTS (+32 more)

### Community 3 - "PixelOffice.tsx"
Cohesion: 0.07
Nodes (55): CHARACTER_APPEARANCES, CharacterAppearance, PALETTE, BLOCKED, CEO_TERMINAL, DESK_SEATS, findPath(), GRID_H (+47 more)

### Community 4 - "Badge"
Cohesion: 0.06
Nodes (34): DecisionLog(), Contact, daysSince(), Deal, DealCard(), dynamic, LOST_OPTIONS, PipelinePage() (+26 more)

### Community 5 - "[id]/page.tsx"
Cohesion: 0.10
Nodes (28): AgentPage(), dynamic, EVENT_WORDS, Finding, Recommendation, Report, SEVERITY, Stat() (+20 more)

### Community 6 - "getSupabase"
Cohesion: 0.07
Nodes (42): POST(), BasicsSchema, PUT(), AGENT_IDS, GovernanceSchema, PUT(), GET(), envName (+34 more)

### Community 7 - "model-discovery.ts"
Cohesion: 0.15
Nodes (21): POST(), RequestSchema, POST(), TestConnectionSchema, verifyLivePlatform(), VerifyResult, ChannelDiscoveryResult, DiscoveredChannel (+13 more)

### Community 8 - "AGENTS.md Canonical AI Project Guide"
Cohesion: 0.18
Nodes (12): AGENTS.md Canonical AI Project Guide, CLAUDE.md Claude Code Orientation, Ember Dark Design System, Global Constraints, Phase 0: Hosted Supabase (No Docker) & Baseline Verification Plan, Review Focus, Task 1: Configure `.env.local` & Push Schema + Seed, Task 2: Phase 0 Unit, Build & Live Local Integration Gate (+4 more)

### Community 9 - "chat/route.ts"
Cohesion: 0.18
Nodes (24): GET(), getOrCreateDirectObjective(), POST(), PostSchema, Task 3: Automatic Session Rotation & Chained Compaction (`lib/agents/session.ts`), normalizeChatReply(), ActiveSession, fallback (+16 more)

### Community 10 - "llm-adapter.ts"
Cohesion: 0.13
Nodes (29): Prompt Caching & Automatic Session Rotation Implementation Plan, Task 2: Multi-Provider Prompt Caching & Cache Token Extraction, Task 4: Wire Into `/api/agents/[agentKey]/chat` & `AgentChatPanel` UI, callProviderPayload(), callProviderText(), consumeSseLines(), DEFAULT_MODEL_BY_PROVIDER, generateTextForAgent() (+21 more)

### Community 12 - "workspace.ts"
Cohesion: 0.15
Nodes (19): GET(), maskApiKey(), POST(), SecretUpsertSchema, dynamic, MarketingAgentDetailRoute(), BotDeskAnimation, BotWorkStatus (+11 more)

### Community 14 - "storedProvider"
Cohesion: 0.08
Nodes (20): GET(), Body, POST(), callTool(), envFor(), headersFor(), INFO, listTools() (+12 more)

### Community 15 - "Button"
Cohesion: 0.32
Nodes (5): PauseToggle(), RunTaskButton(), Button(), buttonVariants, react

### Community 16 - "rules/page.tsx"
Cohesion: 0.17
Nodes (37): ConnectionsPage(), dynamic, DataPage(), dynamic, dynamic, KnowledgePage(), EventTable(), TaskTable() (+29 more)

### Community 18 - "workspace.ts"
Cohesion: 0.09
Nodes (30): DELETE(), POST(), GET(), QuerySchema, PATCH(), DELETE(), PATCH(), POST() (+22 more)

### Community 19 - "app/page.tsx"
Cohesion: 0.07
Nodes (42): AgentEvent, AgentsPage(), dynamic, Finding, Outcome, Recommendation, ReportRow, SEVERITY (+34 more)

### Community 20 - "task-run.ts"
Cohesion: 0.13
Nodes (22): POST(), 7. Risks, Guardrails, Compliance & Failure Modes, Per-Agent Chat & Priority-Wise Task Delegation Plan, Research Summary: Paperclip vs. Ai-CEO, Task 1: Database Migration (`agent_messages` + `tasks.priority` & `tasks.bot_id`), Task 2: Priority Ranking & Sub-Agent Routing (`lib/agents/priority.ts`, `ceo.ts`, `workflows/task-run.ts`, `department.ts`), Task 3: Unified Agent Chat & Delegation API (`/api/agents/[agentKey]/chat`), Task 4: Reusable `AgentChatPanel` UI Across CEO, Marketing Head & All Bots (+14 more)

### Community 21 - "local-store.ts"
Cohesion: 0.22
Nodes (20): Task 1: DB Migration & Local Store Session Support, appendLocalMessage(), chatKey(), createLocalSession(), deleteLocalSecret(), getLocalActiveSession(), getLocalMessages(), getLocalSessionById() (+12 more)

### Community 22 - "rules-forms.tsx"
Cohesion: 0.27
Nodes (10): AddRuleForm(), onSubmit(), DeleteRuleButton(), remove(), GovernanceForm(), onSubmit(), ScopeGroup, send() (+2 more)

### Community 23 - "deliverables.ts"
Cohesion: 0.22
Nodes (12): CreateSchema, GET(), POST(), DeliverableFile, DELIVERABLES_DIR, escapeHtml(), listDeliverables(), markdownToSimpleHtml() (+4 more)

### Community 24 - "marketing.ts"
Cohesion: 0.13
Nodes (36): 3.1 SEO (Search Engine Optimization), 4.2 REGISTRY Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), 6.1 North-Star Verification Metrics, 6. Phased Implementation Roadmap & Verification Metrics, A. Buying-Intent Keyword Clustering & Cannibalization Guard, B. Technical SEO & Core Web Vitals (CrUX + Crawlability), C. Internal Linking Graph & Anchor Equity, D. E-E-A-T & Google People-First Compliance (+28 more)

### Community 25 - "budget.ts"
Cohesion: 0.13
Nodes (21): budgetsFor(), blockedBot, ceoCredit, daily, life, monthly, now, okBot (+13 more)

### Community 26 - "Article"
Cohesion: 0.09
Nodes (22): 1.1 Empirical Industry Benchmarks (2025–2026), 1. Executive Overview & 2025–2026 Empirical Benchmarks, 2.1 Unified SEO + GEO + AEO Pipeline, 2.2 Publish Gate & Approval Sequence, 2. Target Architecture & End-to-End Pipeline, 3.2 GEO (Generative Engine Optimization), 3.3 AEO (Answer Engine Optimization), 3. Detailed Design by Sub-Capability (+14 more)

### Community 27 - "agent-detail-page.tsx"
Cohesion: 0.10
Nodes (15): AGENT_OPTIONS, AgentAssetsPanel(), AgentNotification, AssetDocument, AssetMedia, attachAssetToAgentChat(), DEPARTMENT_OPTIONS, ADAPTER_TO_PROVIDER (+7 more)

### Community 28 - "validateClaims"
Cohesion: 0.13
Nodes (20): Global Constraints, Phase 1: Product & Market Intelligence, Hybrid Search & Claims Grounding Plan, Review Focus, Task 1: Intelligence & Claims Library Schema Migration, Task 2: Deterministic Claim Grounding Validator (`validateClaims`), Task 4: Phase 1 Integration & Verification Gate, approved, bad (+12 more)

### Community 29 - "intake.ts"
Cohesion: 0.13
Nodes (14): POST(), POST(), 3.3 Performance Tracking via Google Analytics (GA4), A. Authentication & Credential Storage, B. GA4 Data API v1 (`runReport`) Design, C. GA4 Measurement Protocol (Server-Side CRM & Funnel Events), ingestKpis(), BatchSchema (+6 more)

### Community 30 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 31 - "department.ts"
Cohesion: 0.38
Nodes (9): mcpToolsFor(), JsonSchema, McpPermission, mcpToolName(), paramSummary(), parseMcpToolName(), resultSummary(), servesDepartment() (+1 more)

### Community 32 - "claude-cli.ts"
Cohesion: 0.15
Nodes (11): register(), claudeBinary(), execFileAsync, runClaude(), TokenUsage, tokenUsageFrom(), UsageCallback, ensureLocalSearxng() (+3 more)

### Community 33 - "intelligence-signals.ts"
Cohesion: 0.09
Nodes (23): Task 3: ODI Gap Scoring, Competitor Diffing & Intelligence Workflow, contentSha256(), hasContentChanged(), Article, dailyCounts(), decodeXml(), dedupeArticles(), detectSpikes() (+15 more)

### Community 34 - "department.ts"
Cohesion: 0.17
Nodes (19): End-to-end flow, Task 4: Atomic Task Claiming, Concurrency Guard & Runtime Policy Enforcement, actOnChoice(), BotScope, botScopeFor(), chooseAction(), DEPARTMENTS, DeptAction (+11 more)

### Community 35 - "mcp-connections.tsx"
Cohesion: 0.18
Nodes (18): AddMcpServerForm(), onSubmit(), Check(), DepartmentPicker(), EMPTY, Field(), McpServerItem(), act() (+10 more)

### Community 36 - "checkPolicy"
Cohesion: 0.11
Nodes (28): POST(), 01 — Product & Market Intelligence Specification, 1. Executive Overview & Empirical Benchmarks, 2.1 High-Level Intelligence Pipeline, 2.2 Sequence: Scheduled Intelligence Refresh to `planForObjective`, 2. Target Architecture & End-to-End Pipeline, 3.1 Deep Product Understanding, 3.2 Domain Research & Competitor Analysis (+20 more)

### Community 37 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowImportingTsExtensions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib (+11 more)

### Community 38 - "publish_article"
Cohesion: 0.13
Nodes (21): B. `REGISTRY.marketing.tools` & Workflows Summary, 5.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), C. Queue, Retry & Idempotency, 5.2 Department Registry (`lib/agents/registry.ts`), 5.2 `REGISTRY` (`lib/agents/registry.ts`) & `ROSTER` (`lib/agents/roster.ts`), CommunityResult, postCommunityReply(), NewsletterEmail (+13 more)

### Community 39 - "checkPolicy"
Cohesion: 0.10
Nodes (23): 1. Purpose & Core Design Invariants, 3. How Everything Works Together in Marketing, 4. Consolidated `Ai-CEO` Integration Blueprint, 5. Recommended Phased Implementation Roadmap, A. Database Schema Additions (`supabase/migrations/`), Autonomous AI Marketing & Growth Agent — Master Architecture & Summary, Step-by-Step Marketing Lifecycle, 5.1 Postgres Schema Extensions (`supabase/migrations/`) (+15 more)

### Community 40 - "agents/executives.ts"
Cohesion: 0.09
Nodes (26): 4.6 UI & Reporting (`lib/marketing/review.ts`, `lib/kpis/metrics.ts`, `app/`), ago(), briefFacts(), Business, clip(), ExecutiveId, EXECUTIVES, Facts (+18 more)

### Community 41 - "B. `REGISTRY.marketing.tools` & Workflows Summary"
Cohesion: 0.16
Nodes (20): 1. Executive Overview & Real-World Benchmarks, 2. Target Architecture & End-to-End Pipeline, 3.1 Grounding in the Messaging House & Claims Library (Zero-Hallucination Architecture), 3.2 Long-Form SEO Blog Posts (`draft_seo_article`), 3.3 Lifecycle Newsletters & Behavioral Nurture (`draft_newsletter`, `draft_lifecycle_email`), 3.4 Multi-Platform Social & Community Copy (`draft_social_post`, `draft_community_reply`), 3. Detailed Design: Automated Content Creation, 4.1 Dual-Engine Routing Matrix (+12 more)

### Community 42 - "package.json"
Cohesion: 0.16
Nodes (16): devDependencies, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5, name (+8 more)

### Community 43 - "dependencies"
Cohesion: 0.09
Nodes (23): Extractor, dependencies, class-variance-authority@^0.7.1, cn@^0.5.2, @huggingface/transformers@^4.3.2, lucide-react@^1.78.0, motion@^14.14.0, next@16.4.6 (+15 more)

### Community 44 - "knowledge-forms.tsx"
Cohesion: 0.20
Nodes (13): DeleteDocumentButton(), remove(), DistillLessonsButton(), run(), DocumentForm(), onSubmit(), send(), Status (+5 more)

### Community 45 - "Autonomous AI Marketing & Growth Agent Implementation Plan"
Cohesion: 0.10
Nodes (21): Autonomous AI Marketing & Growth Agent Implementation Plan, Global Constraints, Open-Source Repository Selection & Integration Strategy, Phase 0: Environment, Supabase & Baseline Verification, Phase 1: Product & Market Intelligence + Claims Grounding, Phase 2: Search & AI Visibility (SEO, GEO, AEO) & CMS Pipeline, Phase 3: Content & Visual Creative Engine, Phase 5: Paid Acquisition (Meta Ads Manager + CAPI) (+13 more)

### Community 46 - "06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline"
Cohesion: 0.10
Nodes (20): 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline, 1.1 Real-World Industry Benchmarks & Platform Shifts (2025–2026), 1. Executive Overview & Empirical Benchmarks (2025–2026), 2.1 Social Media OAuth, Scheduling & Publishing Flow, 2.2 Automated Blog Generation & Multi-CMS Publishing Pipeline, 2. Target Architecture & End-to-End Pipelines, 3.1 LinkedIn Community Management / Posts API, 3.2 X (Twitter) API v2 (+12 more)

### Community 47 - "competitor-analysis.ts"
Cohesion: 0.10
Nodes (29): AI_PATTERNS, contentQuality, countSyllables(), detectSiteFeatures(), discoverCompetitors(), EXCLUDED_DOMAINS, EXCLUDED_PATH_PARTS, EXCLUDED_TLD_SUFFIXES (+21 more)

### Community 48 - "campaignReadout"
Cohesion: 0.10
Nodes (34): 2. Specification Index, 1. Executive Overview & Real-World Benchmarks, 2. Target Architecture & End-to-End Pipeline, 4.1 Postgres Schema (`supabase/migrations/`), 4.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`), 4.3 Policy Engine & Publish Gate (`lib/policy/`), 4.4 Durable Workflows (`workflows/`), 4.5 Connectors & API Routes (`lib/connectors/`, `app/api/`) (+26 more)

### Community 49 - "unsubscribe.ts"
Cohesion: 0.20
Nodes (14): GET(), page(), POST(), unsubscribe(), escapeLittle(), PostResult, postToLinkedIn(), subs (+6 more)

### Community 50 - "pipeline-forms.tsx"
Cohesion: 0.29
Nodes (9): AddContactForm(), onSubmit(), EMPTY, MoveDealForm(), onSubmit(), Option, send(), Status (+1 more)

### Community 51 - "kpi-intake.tsx"
Cohesion: 0.36
Nodes (8): CsvKpiUpload(), onSubmit(), ManualKpiForm(), onSubmit(), send(), Status, StatusLine(), parseKpiCsv()

### Community 52 - "research.check.mjs"
Cohesion: 0.10
Nodes (29): classifyPageType(), PageSignals, crawlOne(), crawlWebsite(), detectChallengePage(), discoverSitemapPages(), parseSitemapXml(), prioritizeSitemapUrls() (+21 more)

### Community 53 - "flow.ts"
Cohesion: 0.16
Nodes (20): POST(), POST(), approveCampaign(), BriefSchema, CampaignError, campaignTimes(), cancelCampaign(), createCampaign() (+12 more)

### Community 54 - "signals.check.mjs"
Cohesion: 0.06
Nodes (29): ab, cdx, daily, dd, gaps, gd, gh, headed (+21 more)

### Community 55 - "web-search.ts"
Cohesion: 0.19
Nodes (22): clean(), dedupeSearchResults(), engineCooldownUntil, execFileAsync, fetchJsonWithTimeout(), isBlockError(), keylessEngine(), parseBraveHtml() (+14 more)

### Community 56 - "signals-fetch.ts"
Cohesion: 0.12
Nodes (25): gdeltDate(), parseGdeltArtlist(), parseGdeltTimeline(), findPricingLinks(), parseWaybackCdx(), pickEvenly(), isAllowedByRobots(), KEY_ALIASES (+17 more)

### Community 57 - "2026-12-07-marketing-growth-agent-plan.md"
Cohesion: 0.09
Nodes (12): 1. Executive Selection (Only the Repos We Need), 2. Static Security Audit Findings, 3. Exact Feature Extraction Blueprint, A. From `kcsujeet/ilamy-calendar` → `Ai-CEO` (`/calendar`), B. From `oliverames/meta-mcp-server` → `Ai-CEO` (`lib/connectors/meta/`), Open-Source Repository Security Audit & Feature Extraction Report, Global Constraints, Phase 5: Free Direct Meta Business + Facebook Ads + CAPI & Fatigue Guardrails Plan (+4 more)

### Community 58 - "05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration"
Cohesion: 0.05
Nodes (46): 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration, 1.1 Strategic Role in Ai-CEO, 1.2 Empirical Industry Benchmarks (2025–2026), 1.3 Meta Marketing API Version Lifecycle (2025–2026), 1. Executive Overview & Real-World Benchmarks, 2.1 End-to-End Architecture Flowchart, 2.2 Sequence Diagram: Draft -> Gate -> Launch & CAPI Deduplication, 2. Target Architecture & End-to-End Pipeline (+38 more)

### Community 59 - "CardHeader"
Cohesion: 0.11
Nodes (18): formatBytes(), GraphEntity, GraphRelation, IndexStatus, KbDocument, KINDS, KnowledgeBase(), reindex() (+10 more)

### Community 60 - "graph.ts"
Cohesion: 0.12
Nodes (22): CAG pack (`knowledgePack`), Pipeline, Retrieval (`retrieveKnowledge`), generateJsonForAgent(), resolveAgentModelConfig(), ResolvedAgentModel, listLocalSecrets(), groupChunks() (+14 more)

### Community 61 - "layout.tsx"
Cohesion: 0.24
Nodes (6): geist, geistMono, metadata, RootLayout(), unbounded, Spotlight()

### Community 62 - "campaign-forms.tsx"
Cohesion: 0.27
Nodes (9): act(), CampaignBriefForm(), onSubmit(), EMPTY, Field(), Option, send(), Status (+1 more)

### Community 63 - "model-discovery.ts"
Cohesion: 0.08
Nodes (43): GET(), PATCH(), DELETE(), maskApiKey(), POST(), SecretUpsertSchema, DiscoverSchema, POST() (+35 more)

### Community 64 - "knowledge.check.mjs"
Cohesion: 0.07
Nodes (40): cache, formatPack(), knowledgePack(), PACK_KINDS, PackDoc, buildContext(), ContextChunk, ContextRelation (+32 more)

### Community 65 - "08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings"
Cohesion: 0.04
Nodes (46): 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint, 1.1 What Paperclip (`ultron`) Actually Implements, 1.2 Industry Benchmarks & Best Practices (2025–2026), 1. Executive Overview & Key Findings, 2. Target Architecture & End-to-End Pipeline, 3.1 Visual Office, Agent Presence & Status Animations, 3.2 Department / Org Hierarchy Views, 3.3 Standalone Workspace Layout & Clean Navigation (+38 more)

### Community 66 - "tools/intelligence.ts"
Cohesion: 0.09
Nodes (25): FEATURE_LABELS, featureGaps(), featureMatrixMarkdown(), PageType, serpConsensus(), SiteProfile, brandFromDomain(), CompetitorAnalysis (+17 more)

### Community 67 - "three-office.tsx"
Cohesion: 0.20
Nodes (8): AnimatedBotRig, CablePulse, DESK_POSITIONS, DeskMeta, STATUS_META, MergedMarketingBot, three@^0.187.0, three

### Community 68 - "odi.check.mjs"
Cohesion: 0.31
Nodes (8): h1, h2, ranked, clamp10(), MarketGapInput, odiScore(), RankedMarketGap, rankMarketGaps()

### Community 69 - "org-map.tsx"
Cohesion: 0.12
Nodes (26): AgentIcon(), AgentStatus(), Spectrum(), CEO, curve(), Legend(), Node(), OrgMap() (+18 more)

### Community 70 - "pricing.ts"
Cohesion: 0.17
Nodes (20): AMOUNT, CLEAN(), currencyCode(), dedupePlans(), diffPricing(), extractPricesFromText(), extractPricing(), ISO (+12 more)

### Community 72 - "workflow"
Cohesion: 0.20
Nodes (14): POST(), POST(), EXECUTIVE_ORDER, executivesBlockedReason(), ReviewerId, runExecutive(), notify(), expireApproval() (+6 more)

### Community 75 - "knowledge/ingest.ts"
Cohesion: 0.09
Nodes (41): DELETE(), DocumentSchema, fail(), firstBusinessId(), log(), POST(), PUT(), bad() (+33 more)

### Community 76 - "send"
Cohesion: 0.21
Nodes (13): AddMemberForm(), onSubmit(), AssignTaskForm(), onSubmit(), finish(), ExpertReviewerToggle(), toggle(), Option (+5 more)

### Community 77 - "Label"
Cohesion: 0.29
Nodes (5): ApprovalButtons(), CompanyForm(), NUMBER_FIELDS, Values, Label()

### Community 78 - "ConnectorsTab"
Cohesion: 0.38
Nodes (4): ConnectorsTab(), closeModal(), disconnectPlatform(), testAndConnect()

### Community 79 - "spendBlockedReason"
Cohesion: 0.39
Nodes (6): POST(), generateJson(), distillLessons(), LessonsSchema, distillLessonsWorkflow(), distillStep()

### Community 80 - "url-safety.ts"
Cohesion: 0.16
Nodes (17): Limits, terms of use and honesty rules, loadRobots(), parseRobotsTxt(), collectSitemap(), getHtml(), robotsFor(), throttle(), decodeSitemapBytes() (+9 more)

### Community 81 - "hiring.ts"
Cohesion: 0.14
Nodes (19): Ats, atsApiUrl(), AtsBoard, BOARD_PATTERNS, countBy(), diffRoles(), findAtsBoards(), findCareersLinks() (+11 more)

### Community 82 - "input.tsx"
Cohesion: 0.24
Nodes (5): NewObjectiveForm(), Input(), @base-ui/react@^1.9.0, @base-ui/react, cn

### Community 83 - "Intelligence Bot — Skill"
Cohesion: 0.20
Nodes (9): Competitor analysis (adapted from claude-seo's competitor workflow), From research to messaging, Intelligence Bot — Skill, Market signals (free sources, numbers computed by the tools), Ongoing monitoring, Output format for written answers, Standard procedures, Tools and when to use them (+1 more)

### Community 84 - "site-changes.ts"
Cohesion: 0.17
Nodes (14): contentGaps(), diffSitemaps(), firstSegment(), GapTopic, MAX_SITEMAP_URLS, normalizeLoc(), parseSitemapEntries(), SitemapDiff (+6 more)

### Community 85 - "extract.ts"
Cohesion: 0.16
Nodes (13): BY_EXT, BY_MIME, extractText(), htmlToText(), MAX_FILE_BYTES, MAX_TEXT_CHARS, SourceType, sourceTypeFor() (+5 more)

### Community 86 - "Knowledge backend: local vector RAG + knowledge graph + CAG"
Cohesion: 0.13
Nodes (14): API, Backfill and reindex, Database (`supabase/migrations/20261214000000_knowledge_graph_rag.sql`), Delete a document, Files and caches, Graph, Knowledge backend: local vector RAG + knowledge graph + CAG, Limits (+6 more)

### Community 87 - "keywords.ts"
Cohesion: 0.23
Nodes (14): buildKeywordUniverse(), classifyIntent(), expansionQueries(), headTerm(), KeywordCluster, KeywordIntent, KeywordRow, normalizeKeyword() (+6 more)

### Community 88 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 89 - "ref_node_assert"
Cohesion: 0.16
Nodes (11): POST(), recordSignOff(), all, events, sales, today, assertSignedOff(), signOffContext() (+3 more)

### Community 90 - "resolveApproval"
Cohesion: 0.18
Nodes (12): POST(), Global Constraints, Paperclip Strong-Base & Dynamic Model Discovery Implementation Plan, Paperclip vs. Ai-CEO Gap Summary, Review Focus (Failure Modes to Pin with Tests), Task 1: Dynamic Model Discovery & Custom Endpoint Fetching (API + UI), Task 2: Real Multi-Provider Runtime Adapter Layer, Task 3: Per-Bot Budget Enforcement & Accurate Spend Attribution (+4 more)

### Community 91 - "intelligence/community.ts"
Cohesion: 0.22
Nodes (12): communityByPlatform(), CommunityPost, engagement(), ENTITIES, HnHit, parseHnHits(), parseRedditListing(), RedditChild (+4 more)

### Community 92 - "agent-credentials-card.tsx"
Cohesion: 0.17
Nodes (6): ADAPTER_TO_PROVIDER, AdapterType, AgentCredentialsCard(), BotModelTier, PROVIDER_TO_ADAPTER, SecretProvider

### Community 93 - "chunk.ts"
Cohesion: 0.27
Nodes (8): blocksOf(), chunkDocument, chunkText(), hardSplit(), tailOf(), chunks, text, KnowledgeScope

### Community 94 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 95 - "Intelligence Bot"
Cohesion: 0.22
Nodes (8): Data sources and how each tool uses them, Intelligence Bot, Keys, Original tools (`lib/tools/intelligence.ts`), Signal tools (`lib/tools/intelligence-signals.ts`), Storage, Tools, Verifying

### Community 96 - "3.2 Automated Post Scheduling"
Cohesion: 0.22
Nodes (9): 3.1 Content Planning & Calendar, 3.2 Automated Post Scheduling, 3. Detailed Design for Each Sub-Capability, A. Durable Workflow Scheduling (`workflows/publish.ts`), A. Tier-Based Campaign Templates, B. Multi-Channel Content Calendar, Cadence & Pillar Mapping, B. Timezone-Aware Send Windows, C. UTM Taxonomy & Auto-Tagging (`lib/marketing/utm.ts`) (+1 more)

### Community 99 - "recommendations.ts"
Cohesion: 0.38
Nodes (5): POST(), acceptRecommendation(), EXEC_NAMES, Recommendation, ReportBody

### Community 100 - "Review Focus"
Cohesion: 0.29
Nodes (7): Global Constraints, Phase 2: SEO / GEO / AEO, Multi-CMS Publishing & PDF/Word Export Plan, Review Focus, Task 1: SEO / GEO / AEO Migration, Lint & `/llms.txt`, Task 2: Multi-CMS Adapters (WordPress REST/MCP, Blogspot, Custom Webhook) & IndexNow, Task 3: Downloadable Blog Export (Word `.docx` & PDF), Task 4: Phase 2 Integration & Verification Gate

### Community 101 - "assets/route.ts"
Cohesion: 0.40
Nodes (5): AgentNotification, AssetDocument, AssetMedia, GET(), inferBotKeyFromText()

## Knowledge Gaps
- **7 isolated node(s):** `RFC-9309`, `RFC-9309`, `RFC-9309`, `Marketing Messaging House & Claims Library`, `Campaign Approval, Mid-Point & Readout Loop` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 767 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `getSupabase` to `pipeline/page.tsx`, `profile.ts`, `Badge`, `[id]/page.tsx`, `chat/route.ts`, `llm-adapter.ts`, `workspace.ts`, `storedProvider`, `rules/page.tsx`, `workspace.ts`, `app/page.tsx`, `task-run.ts`, `marketing.ts`, `budget.ts`, `intake.ts`, `department.ts`, `intelligence-signals.ts`, `department.ts`, `checkPolicy`, `publish_article`, `checkPolicy`, `agents/executives.ts`, `campaignReadout`, `unsubscribe.ts`, `flow.ts`, `05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration`, `graph.ts`, `model-discovery.ts`, `knowledge.check.mjs`, `tools/intelligence.ts`, `org-map.tsx`, `workflow`, `knowledge/ingest.ts`, `spendBlockedReason`, `ref_node_assert`, `resolveApproval`, `recommendations.ts`, `assets/route.ts`?**
  _High betweenness centrality (0.280) - this node is a cross-community bridge._
- **What connects `RFC-9309`, `RFC-9309`, `RFC-9309` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `pipeline/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06120218579234973 - nodes in this community are weakly interconnected._
- **Why does `next` connect `getSupabase` to `pipeline/page.tsx`, `workspace-shell.tsx`, `Badge`, `[id]/page.tsx`, `model-discovery.ts`, `chat/route.ts`, `workspace.ts`, `storedProvider`, `Button`, `rules/page.tsx`, `workspace.ts`, `app/page.tsx`, `task-run.ts`, `rules-forms.tsx`, `deliverables.ts`, `agent-detail-page.tsx`, `intake.ts`, `mcp-connections.tsx`, `checkPolicy`, `package.json`, `dependencies`, `knowledge-forms.tsx`, `pipeline-forms.tsx`, `kpi-intake.tsx`, `flow.ts`, `CardHeader`, `layout.tsx`, `campaign-forms.tsx`, `model-discovery.ts`, `org-map.tsx`, `workflow`, `knowledge/ingest.ts`, `send`, `Label`, `spendBlockedReason`, `input.tsx`, `ref_node_assert`, `resolveApproval`, `recommendations.ts`, `assets/route.ts`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **Should `workspace-shell.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08295625942684766 - nodes in this community are weakly interconnected._
- **Why does `checkPolicy()` connect `checkPolicy` to `08 — Paperclip Production Architecture: Department & Individual Bot/Agent Settings`, `workspace-shell.tsx`, `department.ts`, `checkPolicy`, `05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration`, `publish_article`, `Review Focus`, `getSupabase`, `B. `REGISTRY.marketing.tools` & Workflows Summary`, `Autonomous AI Marketing & Growth Agent Implementation Plan`, `06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline`, `campaignReadout`, `task-run.ts`, `marketing.ts`, `2026-12-07-marketing-growth-agent-plan.md`, `Article`, `validateClaims`, `department.ts`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Should `PixelOffice.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0671602326811211 - nodes in this community are weakly interconnected._
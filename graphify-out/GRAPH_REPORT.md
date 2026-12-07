# Graph Report - .  (2026-12-06)

## Corpus Check
- 160 files · ~70,721 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 612 nodes · 1083 edges · 55 communities detected
- Extraction: 77% EXTRACTED · 23% INFERRED · 0% AMBIGUOUS · INFERRED: 254 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Next.js API Route Handlers|Next.js API Route Handlers]]
- [[_COMMUNITY_Campaigns & Approval Deadlines|Campaigns & Approval Deadlines]]
- [[_COMMUNITY_Marketing Connectors & Content|Marketing Connectors & Content]]
- [[_COMMUNITY_Department Agent Execution|Department Agent Execution]]
- [[_COMMUNITY_Budgets & Design System|Budgets & Design System]]
- [[_COMMUNITY_Sales Pipeline & Scoring|Sales Pipeline & Scoring]]
- [[_COMMUNITY_MCP Client & OAuth|MCP Client & OAuth]]
- [[_COMMUNITY_Knowledge & Company Profile|Knowledge & Company Profile]]
- [[_COMMUNITY_Agent Registry & AI Docs|Agent Registry & AI Docs]]
- [[_COMMUNITY_Dashboard App Pages|Dashboard App Pages]]
- [[_COMMUNITY_KPI Intake & CSV Ingestion|KPI Intake & CSV Ingestion]]
- [[_COMMUNITY_Policy Engine & Publish Gate|Policy Engine & Publish Gate]]
- [[_COMMUNITY_Org Map & Token Usage|Org Map & Token Usage]]
- [[_COMMUNITY_CEO Planner & Team Roster|CEO Planner & Team Roster]]
- [[_COMMUNITY_MCP Agent Tool Adapter|MCP Agent Tool Adapter]]
- [[_COMMUNITY_Claude CLI Runtime & Lessons|Claude CLI Runtime & Lessons]]
- [[_COMMUNITY_LinkedIn & Unsubscribe Connectors|LinkedIn & Unsubscribe Connectors]]
- [[_COMMUNITY_Durable Task & Replan Workflows|Durable Task & Replan Workflows]]
- [[_COMMUNITY_Shared UI Table & Badge|Shared UI Table & Badge]]
- [[_COMMUNITY_MCP Connections UI|MCP Connections UI]]
- [[_COMMUNITY_Rules & Team Forms UI|Rules & Team Forms UI]]
- [[_COMMUNITY_Overview Stats & Helpers|Overview Stats & Helpers]]
- [[_COMMUNITY_Campaign Forms UI|Campaign Forms UI]]
- [[_COMMUNITY_Company Profile Form UI|Company Profile Form UI]]
- [[_COMMUNITY_Agent Color & Label Helpers|Agent Color & Label Helpers]]
- [[_COMMUNITY_Root App Layout|Root App Layout]]
- [[_COMMUNITY_page.tsx Module|page.tsx Module]]
- [[_COMMUNITY_page.tsx Module|page.tsx Module]]
- [[_COMMUNITY_AcceptRecommendationButton() Module|AcceptRecommendationButton() Module]]
- [[_COMMUNITY_AgentChip() Module|AgentChip() Module]]
- [[_COMMUNITY_decide() Module|decide() Module]]
- [[_COMMUNITY_kpi-value.tsx Module|kpi-value.tsx Module]]
- [[_COMMUNITY_motion-panel.tsx Module|motion-panel.tsx Module]]
- [[_COMMUNITY_new-objective-form.tsx Module|new-objective-form.tsx Module]]
- [[_COMMUNITY_pause-toggle.tsx Module|pause-toggle.tsx Module]]
- [[_COMMUNITY_pulse-dot.tsx Module|pulse-dot.tsx Module]]
- [[_COMMUNITY_realtime-refresher.tsx Module|realtime-refresher.tsx Module]]
- [[_COMMUNITY_run-task-button.tsx Module|run-task-button.tsx Module]]
- [[_COMMUNITY_site-header.tsx Module|site-header.tsx Module]]
- [[_COMMUNITY_sparkline.tsx Module|sparkline.tsx Module]]
- [[_COMMUNITY_spotlight.tsx Module|spotlight.tsx Module]]
- [[_COMMUNITY_team-strip.tsx Module|team-strip.tsx Module]]
- [[_COMMUNITY_theme-toggle.tsx Module|theme-toggle.tsx Module]]
- [[_COMMUNITY_usage-table.tsx Module|usage-table.tsx Module]]
- [[_COMMUNITY_cn() Module|cn() Module]]
- [[_COMMUNITY_cn() Module|cn() Module]]
- [[_COMMUNITY_label.tsx Module|label.tsx Module]]
- [[_COMMUNITY_separator.tsx Module|separator.tsx Module]]
- [[_COMMUNITY_tabs.tsx Module|tabs.tsx Module]]
- [[_COMMUNITY_Local MCP Test Server|Local MCP Test Server]]
- [[_COMMUNITY_System Architecture Docs|System Architecture Docs]]
- [[_COMMUNITY_Flow C Outcome Evaluation & Lessons Module|Flow C: Outcome Evaluation & Lessons Module]]
- [[_COMMUNITY_OyeLabs Seeded Demo Business Module|OyeLabs Seeded Demo Business Module]]
- [[_COMMUNITY_Marketing Messaging House & Claims Library Module|Marketing Messaging House & Claims Library Module]]
- [[_COMMUNITY_Campaign Approval, Mid-Point & Readout Loop Module|Campaign Approval, Mid-Point & Readout Loop Module]]

## God Nodes (most connected - your core abstractions)
1. `POST()` - 73 edges
2. `getSupabase()` - 67 edges
3. `planForObjective()` - 18 edges
4. `StoredProvider` - 17 edges
5. `GET()` - 15 edges
6. `runDeptTask()` - 15 edges
7. `draft_seo_article()` - 14 edges
8. `DELETE()` - 13 edges
9. `campaignReadout()` - 13 edges
10. `PUT()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Flow B: Task Execution & Policy Gate` --references--> `runDeptTask()`  [EXTRACTED]
  STEVE_PLAN.md → F:\Ai-CEO\lib\agents\department.ts
- `Founder-First & Data-Backed Numbers Principles` --conceptually_related_to--> `financeFacts()`  [INFERRED]
  PRODUCT.md → F:\Ai-CEO\lib\agents\executives.ts
- `Flow A: Objective to Plan` --references--> `planForObjective()`  [EXTRACTED]
  STEVE_PLAN.md → F:\Ai-CEO\lib\agents\ceo.ts
- `Flow B: Task Execution & Policy Gate` --references--> `checkPolicy()`  [EXTRACTED]
  STEVE_PLAN.md → F:\Ai-CEO\lib\policy\check.ts
- `Flow D: KPI Deviation Replan Trigger` --references--> `checkAndReplan()`  [EXTRACTED]
  STEVE_PLAN.md → F:\Ai-CEO\workflows\task-run.ts

## Hyperedges (group relationships)
- **Ai-CEO Plan-Act-Policy-Evaluate Loop** — ceo_planforobjective, department_rundepttask, check_checkpolicy, task_run_checkandreplan [EXTRACTED 0.95]

## Communities

### Community 0 - "Next.js API Route Handlers"
Cohesion: 0.05
Nodes (12): blankToUndefined(), DELETE(), fail(), firstBusinessId(), GET(), isAllowedUrl(), log(), page() (+4 more)

### Community 1 - "Campaigns & Approval Deadlines"
Cohesion: 0.1
Nodes (28): approvalDeadline(), expireApproval(), expireOverdueApprovals(), ttlFor(), campaignWorkflow(), midpointStep(), readoutStep(), timesStep() (+20 more)

### Community 2 - "Marketing Connectors & Content"
Cohesion: 0.11
Nodes (33): postCommunityReply(), emailLive(), sendNewsletterEmails(), approvedItem(), draft_community_reply(), draft_newsletter(), draft_press_release(), draft_seo_article() (+25 more)

### Community 3 - "Department Agent Execution"
Cohesion: 0.09
Nodes (17): actOnChoice(), chooseAction(), deptWithMcp(), lessonsTextFor(), recordSignOff(), resolveApproval(), runDeptTask(), evaluateTask() (+9 more)

### Community 4 - "Budgets & Design System"
Cohesion: 0.13
Nodes (23): budgetsFor(), dailyCapUsd(), spendBlockedReason(), startOfToday(), todaySpendUsd(), Ember Dark Design System, ago(), briefFacts() (+15 more)

### Community 5 - "Sales Pipeline & Scoring"
Cohesion: 0.13
Nodes (22): addContact(), findContact(), firstBusinessId(), moveDeal(), SalesError, str(), add_contact(), draft_outreach() (+14 more)

### Community 6 - "MCP Client & OAuth"
Cohesion: 0.12
Nodes (12): getServiceSupabase(), callTool(), envFor(), headersFor(), listTools(), scrub(), withClient(), finishSignIn() (+4 more)

### Community 7 - "Knowledge & Company Profile"
Cohesion: 0.15
Nodes (13): loadFile(), onSubmit(), remove(), send(), CompanyPage(), companyBrief(), isBlank(), parseProfile() (+5 more)

### Community 8 - "Agent Registry & AI Docs"
Cohesion: 0.13
Nodes (12): AGENTS.md Canonical AI Project Guide, CLAUDE.md Claude Code Orientation, GEMINI.md Gemini / Antigravity Orientation, deptName(), nameOf(), acceptRecommendation(), followupsObjectiveId(), departmentDef() (+4 more)

### Community 9 - "Dashboard App Pages"
Cohesion: 0.14
Nodes (8): daysSince(), plain(), statsOf(), toLocaleString(), usd(), when(), sentence(), workState()

### Community 10 - "KPI Intake & CSV Ingestion"
Cohesion: 0.15
Nodes (7): parseKpiCsv(), ingestKpis(), dateAlias(), toNumber(), validatePoints(), onSubmit(), send()

### Community 11 - "Policy Engine & Publish Gate"
Cohesion: 0.19
Nodes (11): checkPolicy(), Publish Review Gate Specification, bannedPhrasesIn(), act(), mcp(), publish(), evaluateRules(), limitsHit() (+3 more)

### Community 12 - "Org Map & Token Usage"
Cohesion: 0.21
Nodes (10): curve(), list(), pct(), place(), stateOf(), add(), at(), empty() (+2 more)

### Community 13 - "CEO Planner & Team Roster"
Cohesion: 0.2
Nodes (9): planForObjective(), onSubmit(), send(), set(), Flow A: Objective to Plan, findMember(), supervisorOf(), teamBrief() (+1 more)

### Community 14 - "MCP Agent Tool Adapter"
Cohesion: 0.24
Nodes (8): mcpToolsFor(), runMcpTool(), mcpToolName(), paramSummary(), parseMcpToolName(), resultSummary(), servesDepartment(), textOfArgs()

### Community 15 - "Claude CLI Runtime & Lessons"
Cohesion: 0.26
Nodes (7): generateJson(), generateText(), runClaude(), tokenUsageFrom(), distillLessons(), distillLessonsWorkflow(), distillStep()

### Community 16 - "LinkedIn & Unsubscribe Connectors"
Cohesion: 0.28
Nodes (7): escapeLittle(), postToLinkedIn(), newsletterRecipients(), norm(), sig(), signUnsubscribe(), verifyUnsubscribe()

### Community 17 - "Durable Task & Replan Workflows"
Cohesion: 0.41
Nodes (10): Flow D: KPI Deviation Replan Trigger, approvalDeadlineStep(), approvalTimerWorkflow(), approveTaskStep(), approveTaskWorkflow(), checkAndReplan(), expireApprovalStep(), runObjectiveWorkflow() (+2 more)

### Community 18 - "Shared UI Table & Badge"
Cohesion: 0.31
Nodes (5): Badge(), cn(), Table(), TableBody(), TableHeader()

### Community 19 - "MCP Connections UI"
Cohesion: 0.5
Nodes (6): change(), Check(), Field(), onSubmit(), send(), set()

### Community 20 - "Rules & Team Forms UI"
Cohesion: 0.39
Nodes (4): onSubmit(), onSubmit(), send(), toggle()

### Community 21 - "Overview Stats & Helpers"
Cohesion: 0.53
Nodes (4): day(), fmt(), label(), Stat()

### Community 22 - "Campaign Forms UI"
Cohesion: 0.83
Nodes (2): act(), send()

### Community 23 - "Company Profile Form UI"
Cohesion: 0.67
Nodes (2): onSubmit(), set()

### Community 24 - "Agent Color & Label Helpers"
Cohesion: 0.67
Nodes (2): agentColor(), agentLabel()

### Community 25 - "Root App Layout"
Cohesion: 0.67
Nodes (1): RootLayout()

### Community 26 - "page.tsx Module"
Cohesion: 0.67
Nodes (1): words()

### Community 27 - "page.tsx Module"
Cohesion: 0.67
Nodes (1): spentToday()

### Community 28 - "AcceptRecommendationButton() Module"
Cohesion: 0.67
Nodes (1): AcceptRecommendationButton()

### Community 29 - "AgentChip() Module"
Cohesion: 0.67
Nodes (1): AgentChip()

### Community 30 - "decide() Module"
Cohesion: 0.67
Nodes (1): decide()

### Community 31 - "kpi-value.tsx Module"
Cohesion: 0.67
Nodes (1): KpiValue()

### Community 32 - "motion-panel.tsx Module"
Cohesion: 0.67
Nodes (1): MotionPanel()

### Community 33 - "new-objective-form.tsx Module"
Cohesion: 0.67
Nodes (1): NewObjectiveForm()

### Community 34 - "pause-toggle.tsx Module"
Cohesion: 0.67
Nodes (1): PauseToggle()

### Community 35 - "pulse-dot.tsx Module"
Cohesion: 0.67
Nodes (1): PulseDot()

### Community 36 - "realtime-refresher.tsx Module"
Cohesion: 0.67
Nodes (1): RealtimeRefresher()

### Community 37 - "run-task-button.tsx Module"
Cohesion: 0.67
Nodes (1): RunTaskButton()

### Community 38 - "site-header.tsx Module"
Cohesion: 0.67
Nodes (1): Mark()

### Community 39 - "sparkline.tsx Module"
Cohesion: 0.67
Nodes (1): Sparkline()

### Community 40 - "spotlight.tsx Module"
Cohesion: 0.67
Nodes (1): Spotlight()

### Community 41 - "team-strip.tsx Module"
Cohesion: 0.67
Nodes (1): rank()

### Community 42 - "theme-toggle.tsx Module"
Cohesion: 0.67
Nodes (1): ThemeToggle()

### Community 43 - "usage-table.tsx Module"
Cohesion: 0.67
Nodes (1): money()

### Community 44 - "cn() Module"
Cohesion: 0.67
Nodes (1): cn()

### Community 45 - "cn() Module"
Cohesion: 0.67
Nodes (1): cn()

### Community 46 - "label.tsx Module"
Cohesion: 0.67
Nodes (1): cn()

### Community 47 - "separator.tsx Module"
Cohesion: 0.67
Nodes (1): cn()

### Community 48 - "tabs.tsx Module"
Cohesion: 0.67
Nodes (1): Tabs()

### Community 49 - "Local MCP Test Server"
Cohesion: 0.67
Nodes (1): makeServer()

### Community 50 - "System Architecture Docs"
Cohesion: 1.0
Nodes (2): README.md Local Setup & Dashboard Guide, Ai-CEO (Steve) Agent Loop Architecture

### Community 71 - "Flow C: Outcome Evaluation & Lessons Module"
Cohesion: 1.0
Nodes (1): Flow C: Outcome Evaluation & Lessons

### Community 72 - "OyeLabs Seeded Demo Business Module"
Cohesion: 1.0
Nodes (1): OyeLabs Seeded Demo Business

### Community 73 - "Marketing Messaging House & Claims Library Module"
Cohesion: 1.0
Nodes (1): Marketing Messaging House & Claims Library

### Community 74 - "Campaign Approval, Mid-Point & Readout Loop Module"
Cohesion: 1.0
Nodes (1): Campaign Approval, Mid-Point & Readout Loop

## Knowledge Gaps
- **13 isolated node(s):** `Ai-CEO (Steve) Agent Loop Architecture`, `Flow A: Objective to Plan`, `Flow C: Outcome Evaluation & Lessons`, `Flow D: KPI Deviation Replan Trigger`, `OyeLabs Seeded Demo Business` (+8 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Campaign Forms UI`** (4 nodes): `act()`, `send()`, `campaign-forms.tsx`, `campaign-forms.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Company Profile Form UI`** (4 nodes): `onSubmit()`, `set()`, `company-form.tsx`, `company-form.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Agent Color & Label Helpers`** (4 nodes): `agentColor()`, `agentLabel()`, `colors.ts`, `colors.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Root App Layout`** (3 nodes): `layout.tsx`, `layout.tsx`, `RootLayout()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `page.tsx Module`** (3 nodes): `page.tsx`, `page.tsx`, `words()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `page.tsx Module`** (3 nodes): `page.tsx`, `page.tsx`, `spentToday()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `AcceptRecommendationButton() Module`** (3 nodes): `AcceptRecommendationButton()`, `accept-recommendation-button.tsx`, `accept-recommendation-button.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `AgentChip() Module`** (3 nodes): `AgentChip()`, `agent-chip.tsx`, `agent-chip.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `decide() Module`** (3 nodes): `decide()`, `approval-buttons.tsx`, `approval-buttons.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `kpi-value.tsx Module`** (3 nodes): `kpi-value.tsx`, `kpi-value.tsx`, `KpiValue()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `motion-panel.tsx Module`** (3 nodes): `motion-panel.tsx`, `motion-panel.tsx`, `MotionPanel()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `new-objective-form.tsx Module`** (3 nodes): `new-objective-form.tsx`, `new-objective-form.tsx`, `NewObjectiveForm()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `pause-toggle.tsx Module`** (3 nodes): `pause-toggle.tsx`, `pause-toggle.tsx`, `PauseToggle()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `pulse-dot.tsx Module`** (3 nodes): `pulse-dot.tsx`, `pulse-dot.tsx`, `PulseDot()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `realtime-refresher.tsx Module`** (3 nodes): `realtime-refresher.tsx`, `realtime-refresher.tsx`, `RealtimeRefresher()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `run-task-button.tsx Module`** (3 nodes): `run-task-button.tsx`, `run-task-button.tsx`, `RunTaskButton()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `site-header.tsx Module`** (3 nodes): `site-header.tsx`, `site-header.tsx`, `Mark()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `sparkline.tsx Module`** (3 nodes): `sparkline.tsx`, `sparkline.tsx`, `Sparkline()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `spotlight.tsx Module`** (3 nodes): `spotlight.tsx`, `spotlight.tsx`, `Spotlight()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `team-strip.tsx Module`** (3 nodes): `team-strip.tsx`, `team-strip.tsx`, `rank()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `theme-toggle.tsx Module`** (3 nodes): `theme-toggle.tsx`, `theme-toggle.tsx`, `ThemeToggle()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `usage-table.tsx Module`** (3 nodes): `usage-table.tsx`, `usage-table.tsx`, `money()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `cn() Module`** (3 nodes): `cn()`, `button.tsx`, `button.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `cn() Module`** (3 nodes): `cn()`, `card.tsx`, `card.tsx`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `label.tsx Module`** (3 nodes): `label.tsx`, `label.tsx`, `cn()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `separator.tsx Module`** (3 nodes): `separator.tsx`, `separator.tsx`, `cn()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `tabs.tsx Module`** (3 nodes): `tabs.tsx`, `tabs.tsx`, `Tabs()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Local MCP Test Server`** (3 nodes): `mcp-test-server.mjs`, `makeServer()`, `mcp-test-server.mjs`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `System Architecture Docs`** (2 nodes): `README.md Local Setup & Dashboard Guide`, `Ai-CEO (Steve) Agent Loop Architecture`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Flow C: Outcome Evaluation & Lessons Module`** (1 nodes): `Flow C: Outcome Evaluation & Lessons`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `OyeLabs Seeded Demo Business Module`** (1 nodes): `OyeLabs Seeded Demo Business`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Marketing Messaging House & Claims Library Module`** (1 nodes): `Marketing Messaging House & Claims Library`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Campaign Approval, Mid-Point & Readout Loop Module`** (1 nodes): `Campaign Approval, Mid-Point & Readout Loop`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `Campaigns & Approval Deadlines` to `Next.js API Route Handlers`, `Marketing Connectors & Content`, `Department Agent Execution`, `Budgets & Design System`, `Sales Pipeline & Scoring`, `Knowledge & Company Profile`, `Agent Registry & AI Docs`, `KPI Intake & CSV Ingestion`, `Policy Engine & Publish Gate`, `CEO Planner & Team Roster`, `MCP Agent Tool Adapter`, `Claude CLI Runtime & Lessons`, `Durable Task & Replan Workflows`?**
  _High betweenness centrality (0.305) - this node is a cross-community bridge._
- **Why does `POST()` connect `Next.js API Route Handlers` to `Campaigns & Approval Deadlines`, `Department Agent Execution`, `Budgets & Design System`, `Sales Pipeline & Scoring`, `MCP Client & OAuth`, `Agent Registry & AI Docs`, `KPI Intake & CSV Ingestion`, `CEO Planner & Team Roster`?**
  _High betweenness centrality (0.181) - this node is a cross-community bridge._
- **Why does `GET()` connect `Next.js API Route Handlers` to `Marketing Connectors & Content`, `Department Agent Execution`, `MCP Client & OAuth`, `Agent Registry & AI Docs`, `Org Map & Token Usage`, `LinkedIn & Unsubscribe Connectors`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Are the 23 inferred relationships involving `POST()` (e.g. with `getSupabase()` and `createCampaign()`) actually correct?**
  _`POST()` has 23 INFERRED edges - model-reasoned connections that need verification._
- **Are the 65 inferred relationships involving `getSupabase()` (e.g. with `POST()` and `PUT()`) actually correct?**
  _`getSupabase()` has 65 INFERRED edges - model-reasoned connections that need verification._
- **Are the 15 inferred relationships involving `planForObjective()` (e.g. with `POST()` and `getSupabase()`) actually correct?**
  _`planForObjective()` has 15 INFERRED edges - model-reasoned connections that need verification._
- **Are the 9 inferred relationships involving `GET()` (e.g. with `DELETE()` and `POST()`) actually correct?**
  _`GET()` has 9 INFERRED edges - model-reasoned connections that need verification._
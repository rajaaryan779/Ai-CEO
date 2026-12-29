# Department Spec: Marketing (v0.1)

**Status:** Spec, partly built (see "What is built today" below). **Owner (human):** Head of Product & Growth (Team page; supervises `marketing`) **Last updated:** 11 Dec 2026
**One-line purpose:** Decide who we talk to and what we say, then say it well and consistently across brand, content, email, community and press, through campaigns that are approved before they start and measured when they end.

---

## What is built today (11 Dec 2026)

The sections below are the spec. This is what the code does now; anything not listed here is still planned.

- **One department, six sub-bots.** `REGISTRY.marketing` (`lib/agents/registry.ts`) is the "Marketing Head" and owns every marketing tool. `lib/marketing/bots.ts` splits the work across six sub-bots, each scoped to a subset of tools (`defaultTools`), editable per business in `marketing_bot_configs`:

  | Bot id | Name | Default tools |
  |---|---|---|
  | `intel` | Intelligence Bot | 17 research tools (competitors, crawl, search, keywords, pricing, sitemaps, news, community, hiring, gaps, messaging house, KPI tree). See [`docs/intelligence-bot.md`](../intelligence-bot.md). |
  | `seo` | SEO / GEO / AEO Bot | `draft_seo_article`, `plan_seo_refresh` |
  | `creative` | Content & Creative Bot | `draft_social_post`, `draft_newsletter`, `draft_press_release`, `draft_community_reply` |
  | `scheduler` | Planner & Scheduler Bot | none yet |
  | `publisher` | Social & CMS Publisher | `publish_article`, `check_sent_articles`, `publish_social_post`, `send_newsletter`, `reply_in_community` |
  | `analytics` | Meta Ads & Analytics Bot | `report_meta_ads` |

- **Task flow.** The CEO (`lib/agents/ceo.ts`) plans tasks and, for marketing, picks a `bot_id` (only bots with tools). `runDeptTask` (`lib/agents/department.ts`) narrows the tool list to that bot (`botScopeFor` / `scopeDeptToBot`; paused bot = task stays queued), adds its skill file (`lib/marketing/skills/<bot>.md`, today only `intel.md`), uses the bot's own model and key (`resolveAgentModelConfig`, `lib/agents/llm-adapter.ts`), then runs the policy check and the tool. Per-bot "needs approval" and "blocked" tool lists come from Bot Settings.
- **Reports and handoffs.** After a marketing tool finishes, the bot reports to Marketing Head (a `marketing_handoffs` row to `marketing_head`), Marketing Head reports to the CEO (`events` type `department_report_to_ceo`, for failed tasks too; the CEO reads it when it plans, chats and reviews the goal), and if `marketing_department_settings.auto_handoff` is on, a handoff to the bot's first handoff target is logged. Handoffs are a trace (shown in **Collab & Feedback**); they do not create tasks.
- **Chat vs Delegate Task.** Every agent page has a chat panel (`components/agent-chat-panel.tsx`, `POST /api/agents/[agentKey]/chat`). **Chat** cannot run tools or save anything (`lib/agents/chat.ts`; a tool-call reply is rewritten into "switch to Delegate Task"). **Delegate Task** creates a prioritized task (Marketing Head can target a bot) and runs it through `runDeptTask`; delegating to the CEO creates an objective and a plan.
- **Knowledge (three scopes).** Company (home **Database** tab and `/knowledge`), department (Marketing workspace **Database & RAG** tab) and agent (each agent's **Documents** tab). Which of company/department a marketing agent reads is the scope switch `marketing_department_settings.knowledge_scope` (`department_only`, `global_and_department`, `global_only`), enforced in `lib/knowledge/retrieve.ts`; the agent's own scope is always read. Retrieval (local vectors + knowledge graph) and the CAG pack (messaging, brand, policy, pricing documents) go into chat, delegated tasks and the CEO's plan. Detail: [`docs/knowledge-rag.md`](../knowledge-rag.md), [`docs/knowledge-ui.md`](../knowledge-ui.md).
- **Workspace UI.** `/departments/marketing` (`components/marketing/workspace-shell.tsx`) has tabs Employee Room, Employees & Hierarchy, Planner & Scheduler, Database & RAG, Connectors, Department Settings, Collab & Feedback. Each bot opens in its own window at `/departments/marketing/agents/[botId]` (tabs Workspace & Chat, Documents, Media; settings for model, per-agent API key, run policy, spend cap, tool permissions, handoffs). `/agents/marketing` shows Marketing Head with chat, credentials, knowledge base and the `MarketingOffice` panel.
- **Not built yet:** `draft_campaign_brief`, `update_messaging_house`, `draft_content_piece`, `draft_lifecycle_email`, `draft_sales_asset`; per-channel daily post caps (`channel_caps` is saved but not enforced); campaign budget checks on tool spend; author/AI-use checks in the gate; a Growth department (there is no `growth.md` or `growth` registry entry; SEO lives in Marketing).

---

## 1. Purpose and definition of success

Marketing is the **strategy and voice layer**. It owns segments, positioning, the messaging house, brand, content (Hero and Hub), lifecycle email, community, comms/PR and the campaign system. It does not own acquisition channels, landing pages or experiments (Growth, a planned department with no spec file or registry entry yet; until then SEO work sits in Marketing) or 1:1 outreach (Sales, see `sales.md`).

**North-star outcome:** campaigns hit their target. Measured as **share of completed campaigns that reach at least 70% of their target value** (rolling 90 days), plus the north-star KPI from the company profile (`north_star_metric`) as the shared output.

**"No result" threshold (triggers an escalation pitch, §7):**
- A live campaign is below 35% of its target at the halfway point of its run, or
- Two campaigns in a row close under 70% of target, or
- The messaging house is older than 90 days or contradicts the current company profile (e.g. pricing changed).

## 2. Benchmark: how strong companies run this

| Company/practice | What they do (with source) | What we adopt |
|---|---|---|
| Product marketing vs growth split (Crayon) | Product marketing owns positioning, messaging, launch planning and competitive narrative ("story-first"); growth starts from how users meet the product and works on acquisition, conversion and retention ("user-first"). [Crayon] | Marketing owns positioning, the messaging house and launches. Growth owns channels, pages and experiments. Both read the same messaging house. |
| Launch tiers (Product Marketing Alliance) | Three priority levels; tier set by how new the release is and whether it aims to win new customers or keep existing ones; each tier maps to a checklist of activities. [PMA] | Every launch or campaign gets a tier (1-3). The tier decides the channels, assets and who approves. |
| Hero / Hub / Help (Google, via SEJ) | Hero is rare and big, Hub is recurring on a fixed cadence, Help is evergreen and answers questions. Google says consistency matters more than volume. [SEJ] | Marketing plans Hero and Hub on a fixed calendar. Help (search-led) is written by Growth to the same pillars. |
| Advertising substantiation (FTC) | Proof must exist before an ad runs; health/safety claims need scientific evidence; endorsements must reflect typical results and disclose paid relationships. [FTC ads] | A **claims library** inside the messaging house: every proof point links to evidence. The publish gate blocks unlisted claims. |
| Bulk email rules (Gmail) | Bulk senders need SPF, DKIM and DMARC, one-click unsubscribe and a spam rate under 0.3% (aim under 0.1%); unsubscribes honoured within 48 hours. [Gmail 81126, 14229414] | Lifecycle email uses a proper email service with one-click unsubscribe, a shared suppression list with Sales and auto-pause on complaints. |
| People-first content (Google) | Content should show who wrote it, how (including AI use) and why; YMYL topics get more weight on trust. [Google helpful content] | Named author on every article, AI-use note where readers would wonder, expert reviewer for regulated businesses. |

## 3. Roles: agents and humans

| Role | Agent or human | Owns | Owner metric (outcome) | Must never do |
|---|---|---|---|---|
| Marketing lead | `marketing` agent (strong model) | Weekly plan, campaign briefs, weekly review, pitches | Campaign hit rate (§1) | Launch a campaign without founder approval |
| Product marketing | Sub-role (prompt + tools) | Segments/ICPs, positioning, messaging house, launch tiers, sales enablement | Lead-to-customer conversion of the target segment | Invent proof points; change pricing or promises |
| Content & brand | Sub-role | Hero/Hub content, brand guide, editorial calendar | Engaged reach (clicks, replies, shares per piece) | Publish anything outside the publish gate |
| Lifecycle | Sub-role | Newsletter, onboarding and nurture journeys to opted-in people | Trial-to-paid (or activation) rate of emailed cohorts vs not emailed | Email anyone without consent; send 1:1 sales email |
| Community | Sub-role | Replies and threads in owned community spaces | Active members; median first-reply time | Argue, promise features, or post without the gate |
| Comms / PR | Sub-role | Press releases, founder posts, pitches drafted for humans | Earned mentions | Contact journalists itself in v1 (a human sends) |
| Marketing ops & compliance | Code + rules | Publish gate, banned phrases, claims library, audit log | Zero public-content incidents | Be skipped for "small" posts |
| Founder | Human | Approves campaigns, messaging house changes, Tier 1-2 launches | - | - |
| Expert reviewer | Human (regulated businesses only) | Signs off sensitive public content | Review turnaround | - |

**Build order:** messaging house and campaign system first (they steer every other department), then the publish gate, then content + social publishing, then lifecycle email, then community and comms. All sub-roles stay inside the one `marketing` registry entry. **Built:** the tools are now split across six sub-bots (`lib/marketing/bots.ts`, see the top of this doc) that share that registry entry; they do not map one-to-one to the sub-roles above.

## 4. Strategy layer (what is decided before execution)

All of it lives in **one knowledge document of kind `messaging`** (the messaging house), versioned, founder-approved. Customer-facing agents get it in every prompt, like the brand guide today.

| Section | Content |
|---|---|
| Segments / ICPs | 1-4 segments: who, problem, current alternative, buying trigger, objections, disqualifiers |
| Positioning | Category, target, main benefit, competitive alternative, why we win |
| Core message | One sentence |
| Pillars | 3 pillars; each with 2-4 proof points; **each proof point has a source** (document, KPI or URL) |
| Claims library | "May say" (with evidence) and "never say" lists; the never-say list feeds banned-phrase rules |
| Words | Words we use / avoid (complements the `brand` document) |
| Launch tiers | What counts as Tier 1, 2, 3 for this business and the checklist per tier |

**Rule:** a content brief or campaign brief must name a segment and a pillar. If it cannot, it does not get made.

**Launch tiers (default, editable per business):**

| Tier | When | Gets | Approves |
|---|---|---|---|
| 1 | New product, new segment, price change (a few a year) | Campaign + Hero content + PR + lifecycle sequence + sales enablement | Founder |
| 2 | Meaningful feature for an existing segment | Campaign + Hub piece + newsletter + social | Founder (campaign approval) |
| 3 | Small improvement | Changelog line + one social post | Marketing agent within rules |

## 5. Operating loop and cadence

```
Quarter: founder sets goals -> Marketing refreshes messaging house (founder approves)
Campaign: brief (agent or founder) -> founder approves -> becomes a goal (objective with campaign_id)
          -> CEO plans tasks across Marketing / Growth / Sales -> drafts -> publish gate -> approval -> live
          -> end_date: readout workflow computes facts in code -> model writes learnings -> saved as lessons
Week:     weekly review report (facts in code) -> recommendations -> one-click tasks
Off track: pitch to founder (§7)
```

| Cadence | What happens | Where it plugs in |
|---|---|---|
| Daily | Community replies drafted; scheduled posts checked; campaign KPIs pulled | Tasks via CEO plan; approvals queue on Overview |
| Weekly | Hub content published to calendar; Marketing weekly review (§9) | `reports` row; recommendations → tasks (`lib/agents/recommendations.ts`) |
| Per campaign | Readout at `end_date` (durable `sleep` in a workflow) | `campaigns.readout`, `lessons`, decision log |
| Monthly | Claims library and competitor notes refreshed (Research hands over briefs) | Messaging house update → founder approval |
| Quarterly | Positioning review; launch calendar for next quarter | Founder meeting; objectives |

**Campaign system (built: `campaigns` table, `objectives.campaign_id`, `lib/campaigns/flow.ts`, `workflows/campaign.ts`, `/campaigns` page, `POST /api/campaigns`, `POST /api/campaigns/[id]` with `{action: "approve" | "cancel"}`).**

Brief fields (existing columns): `name`, `goal`, `audience`, `message`, `channels`, `offer`, `budget_usd`, `target_metric`, `target_value`, `end_date`, `baseline_value`, `tier` (1-3), `segment` and `pillar` (names from the messaging house), `no_result_value` (the mid-point floor). Still proposed: `owner_department`.

1. **Draft:** the founder fills the form on `/campaigns` (the agent tool `draft_campaign_brief` is not built).
2. **Founder approves:** status `approved`, `approved_at` set, `baseline_value` captured in code from the latest KPI snapshot.
3. **Becomes a goal:** code creates an `objectives` row (`kind = 'goal'`, `campaign_id`, `target_metric`, `target_value`, `deadline = end_date`) and calls `planForObjective`. The CEO's prompt gets the brief, so tasks carry its message and channels.
4. **Mid-point check:** a workflow sleeps to the halfway date and compares the KPI to `no_result_value`; below it → pitch.
5. **Readout:** at `end_date`, code computes the facts: baseline, final value, change, % of target, spend (tool `amount_usd` + model cost of the objective's tasks), tasks done/failed/rejected, content published with links. The model only writes 1-3 learnings from those facts. Learnings are inserted into `lessons` for the departments involved. Status → `completed`.

## 6. Tools

Tool names must be unique across the registry (`lib/policy/scopes.ts` maps each tool to one department), so publish tools are named per channel.

| Tool | What it does | Params | Today | Real integration target | Public? | Default rule |
|---|---|---|---|---|---|---|
| `draft_social_post` | Drafts a post into the content queue | `{platform, topic}` today; target adds `campaign_id?, pillar` | template text (no model call) saved as a `content_items` draft | Model + `content_items` row | No (draft) | allow |
| `draft_newsletter` | Drafts a newsletter edition | `{topic, audience}` | template → `content_items` draft | Model + `content_items` | No | allow |
| `draft_press_release` | Drafts a release for a human to send | `{headline}` | template → `content_items` draft | Model + `content_items` | No | allow |
| `draft_seo_article` | SEO/GEO article for a buying search, from the company profile and brand/messaging docs | `{keyword, product_url?, product_name?, angle?}` | built (model, `content_items` kind `article`) | - | No (draft) | allow |
| `plan_seo_refresh` | Refresh plan for an existing page | `{url, keyword?}` | built (model) | - | No | allow |
| `publish_article` | Sends an approved article to the connected website | `{content_id}` | WordPress or a custom site (`lib/connectors/article-site.ts`), practice run until one is set up; a draft unless the setting says `publish`; 2 new posts per day | - | **Yes** | needs approval (public scope) |
| `check_sent_articles` | Finds sent drafts that have gone live | `{}` | Reads the website, saves the result in `content_items` | - | No | allow |
| `draft_campaign_brief` | Creates a `campaigns` row in `draft` | brief fields (§5) | missing (campaigns are created on `/campaigns`) | Supabase | No | allow (founder approval is the campaign approval) |
| `update_messaging_house` | Proposes a new version of the `messaging` document | `{section, change, evidence}` | missing; the Intelligence Bot's `propose_messaging_house` drafts a whole messaging house plus claims instead | Supabase `documents` | No | needs approval |
| `draft_content_piece` | Hero/Hub article, script or one-pager | `{format, pillar, segment, campaign_id?}` | missing | Model + `content_items` | No | allow |
| `draft_lifecycle_email` | One step of a journey | `{journey, step, goal}` | missing | Model + `content_items` | No | allow |
| `draft_sales_asset` | Battlecard, one-pager, objection answers for Sales | `{asset, segment}` | missing | `documents` (kind `playbook`) | No | allow |
| `publish_social_post` | Posts an approved draft | `{content_id}` | LinkedIn, dry run until keys are set | LinkedIn Posts API (`lib/connectors/linkedin.ts`), X API v2 `POST /2/tweets`, Bluesky AT Protocol | **Yes** | needs approval (public scope) |
| `send_newsletter` | Sends an approved edition to consented subscribers minus `email_suppressions` | `{content_id}` | Resend batch, dry run until keys are set | Email service broadcast API (Resend Broadcasts or Postmark; `lib/connectors/email.ts`) | **Yes** | needs approval; `max_recipients` limit |
| `draft_community_reply` | Drafts a reply to a community question (the thread is stored in `channel`) | `{thread, question}` | template | Model + `content_items` (kind `community_reply`) | No | allow |
| `reply_in_community` | Posts an approved reply in an owned space | `{content_id}` | dry run only (`lib/connectors/community.ts`) | Discord API / Slack Web API `chat.postMessage` | **Yes** | needs approval (later: allow for replies matching an approved FAQ) |

Everything public is **draft first, approve, then publish**. No tool both writes and publishes.

The Intelligence Bot's 17 research tools (`analyze_competitors`, `web_search`, `crawl_website`, `deep_research`, `ingest_product_surface`, `monitor_competitors`, `mine_market_reviews`, `synthesize_market_gaps`, `propose_messaging_house`, `define_kpi_tree`, `expand_keywords`, `track_competitor_pricing`, `detect_site_changes`, `content_gap_analysis`, `monitor_news_and_mentions`, `listen_community`, `hiring_signals`) are also `marketing` tools; none is public. See [`docs/intelligence-bot.md`](../intelligence-bot.md). Connected MCP servers assigned to Marketing add their tools per run (`deptWithMcp`).

## 7. Hard limits and governance (enforced in code)

**Publish review gate (built in `checkPolicy`, `lib/policy/check.ts`; there is no separate `publish-gate.ts`).** Built today: items 1, 2, 3, 5 (`assertSignedOff`, `lib/policy/expert-review.ts`, checked in the publish tools), 6 (home approvals card), 7, plus a Claims Library check (any public text whose numbers are not in `claims_library`, or cite an expired claim, is denied once the business has registered claims). Item 4 covers only the newsletter today (it refuses to send without `postal_address` and builds unsubscribe links); author and AI-use checks are not built. Public MCP tools are gated too when the founder marks the server "can publish". The design:
1. Registry: each tool entry gets `public: true` when it puts words in front of people outside the company.
2. Rules: a new scope `public` ("Public content") in `matchesScope` that matches any tool marked public. Seeded rule: *public content needs approval* (`scope: public`, `require_approval`).
3. Banned phrases: a rule with `limits.banned_phrases: string[]` (seeded from the messaging house never-say list and red lines). The gate loads the draft text from `content_items` and **denies** if any phrase appears (case-insensitive, word boundaries). This runs before approval, so the founder never sees a draft that breaks a red line.
4. Required parts, checked in code: author name on articles; AI-use note where the business turned it on; unsubscribe link and postal address in email; a source for every number in a claim (matched against the claims library).
5. Regulated businesses (`profile.regulated = true`): the approval goes to the team member marked expert reviewer, and `content_items.reviewed_by` must be set before publish.
6. The approval card on Overview shows the **full draft text**, not just tool params.
7. Every gate result (pass, fail with reasons, approve, reject) is an `events` row (`publish_gate`).

**Other limits:**
- Model spend (built): `spendBlockedReason` (`lib/policy/budget.ts`) checks `budget_policies` from company to department to agent/bot (daily, monthly or lifetime, 80% warning, hard stop, `budget_incidents`) before a task or chat runs.
- Campaign spend (planned): `budget_usd` per campaign; any tool `amount_usd` above the remaining campaign budget is denied. Today the budget is only stated in the CEO's planning prompt.
- Posts per channel per day (planned): default 2 (judgement), enforced in `publish_social_post`. Today the caps are saved in `marketing_department_settings.channel_caps` (Department Settings) but nothing enforces them.
- Newsletter: only to people with consent; suppression list shared with Sales (`email_suppressions`); auto-pause on any spam-complaint rate at or above 0.1% over 7 days.
- No 1:1 email from Marketing. Press and partner pitches are drafted here and sent by a human in v1.
- Never: fake reviews or testimonials, undisclosed paid endorsements, competitor disparagement, promised dates or features not in the profile, deleting published content (deletion is always blocked).

**Escalation pitch** (a `reports` row with `agent = 'marketing'`, sent via `notify`): situation; data with sources and dates; diagnosis; at least two options, each with expected impact, cost and risk; one recommendation; the decision needed and by when. The chosen option becomes a task.

## 8. Metrics

```
Output: campaign hit rate; north-star KPI (profile)
 ├─ Message fit: target-segment lead-to-customer rate     <- input: % of content tied to a pillar+segment; messaging house age
 ├─ Reach & attention: engaged reach per piece; branded search clicks  <- inputs: Hub pieces shipped on schedule; Hero per Tier 1
 ├─ Lifecycle: emailed-cohort trial-to-paid vs control; click rate     <- inputs: journeys live; sends on schedule
 ├─ Community: active members; first-reply time           <- input: replies drafted within 24h
 └─ Earned: mentions                                      <- input: pitches handed to humans
Health: gate failure rate; spam complaint rate; unsubscribe rate
```

| Metric | Definition | Source |
|---|---|---|
| Campaign hit rate | Completed campaigns ≥70% of target / completed campaigns, 90 days | Computed from `campaigns` |
| Branded search clicks | Clicks on queries containing the brand name, weekly | Search Console connector (owned by Growth) |
| Engaged reach | Clicks + replies + shares per published piece | Platform APIs; manual/CSV intake until then |
| Emailed-cohort conversion | Trial-to-paid of people in a journey vs a held-out 10% | Email service webhooks + KPI intake |
| First-reply time | Median minutes from community post to our reply | Community connector events |
| Gate failure rate | Failed gate checks / gate checks | `events` (`publish_gate`) |

## 9. Visibility: what the founder sees

| When | What | Where |
|---|---|---|
| Daily | Drafts waiting for approval (full text), anything the gate blocked and why, campaign KPIs vs target | Overview (approvals, task board); Chief of Staff daily brief gets these facts |
| Weekly | Marketing weekly review: same sections every week (campaigns, content shipped vs calendar, metric tree, gate failures, recommendations) | `reports` (`agent = 'marketing'`, built: `POST /api/marketing/review`, "Run weekly review" on `/agents/marketing`) |
| Per campaign | Brief, status, KPI vs target, readout and learnings | **Campaigns** page (`/campaigns`, built) |
| Monthly | Messaging house changes proposed; claims added/retired | Knowledge page (`/knowledge`) |
| Always | Why the CEO planned a campaign that way | Decision log |
| Always | Bot status, queue, handoff trace, department reports to the CEO, documents and media per agent | `/departments/marketing` workspace and each bot's window (built) |

## 10. Handoffs with other departments

| From → To | What | Trigger |
|---|---|---|
| Marketing bot → Marketing Head → CEO (built) | Tool result summary (`marketing_handoffs`, `events` type `department_report_to_ceo`) | Every finished or failed marketing task |
| Marketing bot → next bot (built, trace only) | Handoff row to the bot's first handoff target | Tool finished and `auto_handoff` on |
| Marketing → Growth | Messaging house, campaign brief, Help topics by pillar | Campaign approved; messaging update |
| Growth → Marketing | Search queries and landing-page results that show which messages convert | Weekly review |
| Marketing → Sales | Battlecards, one-pagers, approved email templates' message blocks | Tier 1-2 launch; messaging update |
| Sales → Marketing | Objections and lost reasons by segment | Monthly; any lost reason seen 3+ times |
| Research → Marketing | Competitor briefs, market scans | Monthly; before Tier 1 |
| Marketing → Support | Launch FAQ and changelog | Before any Tier 1-2 goes live |
| Marketing → Legal | Claims in regulated areas; new offer terms | Gate flags a regulated claim |

## 11. Inputs and data model

**Reads:** profile fields `product`, `customers`, `value_proposition`, `pricing`, `brand_voice`, `competitors`, `red_lines`, `north_star_metric`; documents of kind `messaging`, `brand`, `faq`, `playbook`; KPI snapshots; lessons.

**Built (Supabase migrations `20261124*` to `20261214*`):**
- `messaging` document kind (`lib/knowledge/kinds.ts`, with `MESSAGING_TEMPLATE`); the CAG knowledge pack (`lib/knowledge/cag.ts`) puts messaging, brand, policy and pricing documents into every agent prompt.
- `documents.version`, `documents.approved_at`; knowledge columns `department`, `agent_key`, `scope_key`, index status; `document_chunks`, `kg_entities`, `kg_relations`, `kg_mentions`.
- `campaigns.tier`, `segment`, `pillar`, `no_result_value`; `lessons.source` allows `campaign`.
- `content_items` (kinds `social|newsletter|article|landing_page|email|press|community_reply`, statuses `draft|blocked|in_review|approved|published|rejected`), later plus `scheduled_for`, `utm_params`, `idempotency_key`, `post_format`, `media_urls`, `video_url`.
- `email_subscribers`, `email_suppressions` (unique on business + lower(email)); `team_members.expert_reviewer`; profile `regulated`, `postal_address`.
- `reports.agent` allows `marketing`.
- Intelligence: `claims_library`, `competitors`, `competitor_snapshots`, `market_gaps`, `kpi_tree_nodes`, `intel_snapshots`.
- Workspace: `marketing_bot_configs`, `marketing_department_settings`, `marketing_handoffs`, `department_connections`, `bot_secrets`, `budget_policies`, `budget_incidents`, `agent_messages`, `agent_chat_sessions`; `tasks.bot_id`, `tasks.priority`, `tasks.delegated_by`.

**Still proposed:** `campaigns.owner_department`; profile `ai_disclosure`; `reports.agent` values `growth` and `sales`.

## 12. Build plan

| Phase | What ships | Depends on | How we test it | Status (11 Dec 2026) |
|---|---|---|---|---|
| 0 | Three mock draft tools; brand guide in prompt; `campaigns` table and `messaging` kind | - | - | Done |
| 1 | Messaging house: kind in `kinds.ts`, template, injected into customer-facing prompts | - | Check: a customer-facing prompt contains the messaging doc | Done (via the CAG pack) |
| 2 | Campaign flow: form, approve → objective + plan, mid-point and readout workflows, lessons | Phase 1 | Seed a campaign with a 1-minute `end_date`; readout facts match a hand calculation | Done |
| 3 | `content_items` + publish gate + `public` scope + banned phrases + full-text approval card | - | `rules.check.mjs` cases: banned phrase denies; public tool held; non-public allowed | Done |
| 4 | `publish_social_post` (LinkedIn first) and `send_newsletter` with shared suppression list | Phase 3 | Sandbox account; unsubscribe webhook adds a suppression row within one request | Done, dry run until keys are set (`/api/unsubscribe`) |
| 5 | Weekly review report + Campaigns page | Phases 2-4 | Report facts equal SQL counts | Done |
| 6 | Community replies, expert-reviewer routing | Phase 3 | Regulated test business: publish without `reviewed_by` is denied | Expert review done; community replies dry run only |
| Added | Intelligence Bot research tools; SEO article + WordPress publish; six sub-bots with per-bot model, key, tools and budget; three-scope knowledge base; agent chat + Delegate Task | - | `lib/intelligence/*.check.mjs`, `lib/marketing/*.check.mjs`, `lib/knowledge/knowledge.check.mjs` | Done |
| Next | Campaign brief / messaging / lifecycle / sales-asset tools; channel caps and campaign budget enforcement; Scheduler and Analytics bot tools | - | - | Planned |

## 13. Decisions and open questions

**Decided in this draft:**
- Marketing is the strategy layer; Growth executes acquisition; Sales owns all 1:1 email.
- The messaging house is one versioned `messaging` document, not a table.
- `draft_campaign` moves from Growth to Marketing as `draft_campaign_brief`.
- One shared publish gate in code; public means draft → approve → publish.
- Campaign readout facts are computed in code; the model only writes learnings.

**Open:**
1. Email service for newsletters and journeys (Resend, Postmark, or another)?
2. Which social platforms first for the demo business (LinkedIn only?)
3. Should Tier 3 posts that pass the gate publish without approval after the first 20 clean approvals?
4. Where do owned communities live (Discord, Slack, none yet)?

## 14. Sources

- [Crayon] Product marketing vs growth marketing: https://www.crayon.co/blog/product-marketing-growth-marketing (PMM owns positioning, messaging, launches; growth is user-first)
- [PMA] Product launch tiers framework: https://www.productmarketingalliance.com/product-launch-tiers-framework/ (three priorities; innovation × goal matrix)
- [SEJ] Google YouTube content planning (Hero/Hub/Help, consistency over volume): https://www.searchenginejournal.com/google-youtube-content-planning-guide/383871
- [FTC ads] Advertising FAQs for small business: https://www.ftc.gov/business-guidance/resources/advertising-faqs-guide-small-business (proof before the ad runs; endorsements)
- [Gmail 81126] Email sender guidelines: https://support.google.com/a/answer/81126 (SPF/DKIM/DMARC, one-click unsubscribe)
- [Gmail 14229414] Sender guidelines FAQ: https://support.google.com/a/answer/14229414 (spam rate under 0.1%, never 0.3%; unsubscribe within 48 hours)
- [Google helpful content] https://developers.google.com/search/docs/fundamentals/creating-helpful-content (who/how/why; AI disclosure; YMYL)
- Judgement: posts-per-day default, 90-day messaging refresh, 70%/35% thresholds, held-out 10% email control.

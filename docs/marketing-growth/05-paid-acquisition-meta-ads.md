# 05 — Paid Acquisition: Meta Ads Manager & Conversions API (CAPI) Integration

**Status:** Architecture & Implementation Specification  
**Department:** Marketing / Growth (`marketing` registry agent)  
**Target Codebase:** Ai-CEO (`f:\Ai-CEO`)  
**Last Updated:** December 2026  

---

## Implementation Status (as of 2026-12-22)

A read-only weekly report is built (`report_meta_ads`, see [`docs/meta-ads-reporting.md`](../meta-ads-reporting.md)). It has been tested with sample data only, not with a live account. The rest of this section is from 2026-12-11 and still describes everything else: launching ads, spend caps, CAPI, `meta_*` tables and the sync workflow are not built.

Everything else in this document is still a plan. The groundwork that exists:

- **Bot:** the Meta Ads & Analytics Bot (`analytics` in `lib/marketing/bots.ts`) is defined, with one read-only tool (`report_meta_ads`) and handoff targets `intel` and `seo`.
- **Connection form:** a `meta_ads` form (`ad_account_id`, `access_token`, optional `pixel_id`) exists in `lib/marketing/connector-schemas.ts` and is saved to `department_connections`. `app/api/marketing/connections/test/route.ts` checks the token against Graph API `v25.0/me`, but nothing calls the Marketing API or CAPI.
- **Ad cap setting:** `marketing_department_settings.ad_daily_cap_usd` is stored and shown in settings, but nothing enforces it.
- **Policy pieces this design reuses:** the deletion guard in `lib/policy/rules.ts` (`limitsHit` / `max_amount_usd` / `max_recipients_per_day`), the public-tool publish gate in `lib/policy/check.ts`, and LLM spend caps (`DAILY_COST_CAP_USD`, `todaySpendUsd`, plus hierarchical `budget_policies` from `20261207020000_budget_policies.sql`) in `lib/policy/budget.ts`.

**Not built yet:** every tool in §4.2, every `meta_*` table in §4.1, `content_items.kind = 'ad_creative'` (not in the kind check), `lib/connectors/meta-ads.ts` / `meta-capi.ts`, `workflows/meta-ads-sync.ts`, `adSpendBlockedReason`, and the paid-media rule limits.

---

## 1. Executive Overview & Real-World Benchmarks

### 1.1 Strategic Role in Ai-CEO
Ai-CEO's current marketing stack (`docs/departments/marketing.md`, `lib/agents/registry.ts`) focuses on organic demand capture (SEO articles, LinkedIn posts, newsletters, community replies). Adding **Meta Ads Manager (Facebook & Instagram)** plus **Meta Conversions API (CAPI)** introduces a controllable, measurable paid acquisition channel that feeds directly into Ai-CEO's campaign lifecycle (`campaigns` -> `objectives` -> `tasks` -> `kpi_snapshots` -> `outcomes`).

Because Meta is an interruptive, social-feed environment rather than high-intent search, paid acquisition in Ai-CEO must be **creative-led, CRM-feedback-driven, and strictly spend-governed**:
1. **Every ad is a public asset:** Ad copy and creative specs must be drafted into `content_items`, checked by `checkPolicy()` (`lib/policy/check.ts`) against `banned_phrases` and claims rules, and approved by the founder before going live.
2. **Every dollar is bounded in code:** Paid media spend is governed separately from LLM token spend (`DAILY_COST_CAP_USD` in `lib/policy/budget.ts`), with hard daily/campaign caps and mandatory founder approval before launching campaigns or increasing budgets.
3. **Server-side CAPI closes the attribution loop:** Browser-only Pixel tracking suffers from Safari ITP and ad-blocker signal loss. Sending server-side `Lead`, `Schedule`, and `Purchase` events via CAPI—deduplicated with `event_id`—trains Meta's delivery models (ODAX / Advantage+) on downstream SQL/revenue quality rather than cheap, low-intent clicks.

### 1.2 Empirical Industry Benchmarks (2025–2026)

Data from **WordStream by LocaliQ** (cross-industry US medians) and **B2B SaaS / Tech agency benchmarks** establish realistic baselines and alert thresholds for Ai-CEO's autonomous optimization loop:

| Metric | Cross-Industry Median (WordStream / LocaliQ) | B2B SaaS Cold Prospecting | B2B SaaS Retargeting / Warm | Ai-CEO Alert / Action Threshold |
| :--- | :--- | :--- | :--- | :--- |
| **Link CTR** | Traffic: `1.71% – 1.93%` <br> Leads: `2.59% – 2.70%` | `0.6% – 1.5%` | `1.2% – 2.5%+` | **Warn:** `< 0.7%` (cold) or `< 1.0%` (warm) after 1,000+ impressions |
| **CPC** | Traffic: `$0.60 – $0.70` <br> Leads: `$1.80 – $1.92` | `$1.80 – $8.00+` | `$1.20 – $4.50` | **Warn:** `> $8.00` sustained 72h+ |
| **CPM** | `$10.00 – $20.00` | `$15.00 – $35.00+` | `$18.00 – $40.00` | **Fatigue signal:** `> 30% – 40%` spike above 14-day baseline |
| **Conversion Rate (CVR)** | Leads: `7.72% – 8.54%` | `5.0% – 10.0%` (LP) | `8.0% – 15.0%+` | **Warn:** `< 3.0%` (landing page mismatch) |
| **Cost Per Lead (CPL)** | `$27.39 – $27.66` | `$40.00 – $150.00+` | `$25.00 – $80.00` | **Pause trigger:** `> 1.5x` campaign target CPL after 72h & `>= 2x` target CPL spent |
| **CPA (SQL / Demo)** | N/A | `$250 – $900+` | `$150 – $500` | **Target Lead-to-SQL:** `15% – 41%` (6–12 mo CAC payback) |
| **Weekly Frequency** | `1.5 – 3.0` | `1.0 – 2.0` | `3.0 – 5.0` | **Fatigue cliff:** `> 2.5` (cold) or `> 7.0` (retargeting, causes `28% – 40%` CTR drop) |
| **Creative Lifespan** | `21 – 45 days` | `14 – 30 days` | `14 – 21 days` | Rotate 3–5 new variants/week on active ad sets |

> **B2B SaaS Signal-Quality Warning:** If Meta CPL drops below `$30` for a B2B SaaS offer, empirical agency data indicates the traffic pool is likely skewed toward low-intent consumer/student noise or invalid traffic (IVT), resulting in poor Lead-to-SQL conversion. Ai-CEO must optimize toward CAPI-verified downstream events (`Schedule` / `QualifiedLead` / `Purchase`), not raw link clicks.

### 1.3 Meta Marketing API Version Lifecycle (2025–2026)
Unlike the standard Graph API (~2-year lifespan), the **Meta Marketing API has a ~12-month lifespan**. Hardcoding `v21.0` or `v22.0` in 2026 will fail in production:

| Version | Release Date | Sunset / Deprecation Date | Status (as of Dec 2026) |
| :--- | :--- | :--- | :--- |
| **v22.0** | Jan 21, 2025 | Feb 19, 2026 | **Sunset** |
| **v23.0** | May 29, 2025 | Jun 9, 2026 | **Sunset** |
| **v24.0** | Oct 8, 2025 | Nov 10, 2026 | **Sunset** |
| **v25.0** | Feb 18, 2026 | Feb 23, 2027 (projected) | **Active** |
| **v26.0** | Jul 29, 2026 | ~Mid 2027 | **Active** |
| **v27.0** | Nov 4, 2026 | ~Late 2027 | **Latest Active** |

**Design Requirement:** Parameterize `META_GRAPH_API_VERSION` (defaulting to `v27.0` / `v25.0` minimum) in `lib/connectors/meta-ads.ts` and `lib/connectors/meta-capi.ts`, with an automated deprecation warning check in `/connections`.

---

## 2. Target Architecture & End-to-End Pipeline

### 2.1 End-to-End Architecture Flowchart

```mermaid
flowchart TD
    F["Founder / Campaign Brief (campaigns table)"] -->|approveCampaign| CEO["CEO Planner (planForObjective)"]
    CEO -->|creates queued tasks| MKT["Marketing Agent (chooseAction)"]

    MKT -->|1. draft_meta_ad_creative| CI["content_items (kind = ad_creative, status = draft)"]
    MKT -->|2. launch_meta_campaign / update_meta_budget| GATE{"Policy Engine & Publish Gate (checkPolicy)"}

    GATE -->|deny: banned_phrases / delete / over budget_usd| BLK["Task Blocked + publish_gate event"]
    GATE -->|require_approval: public=true or spend increase| HOLD["needs_approval + approvalTimerWorkflow"]
    HOLD -->|Founder Rejects / TTL Expires| EXP["Task Failed (approval_expired)"]
    HOLD -->|Founder Approves| EXEC["resolveApproval -> Meta Ads Connector"]

    EXEC -->|Sandbox or Live| META["Meta Marketing API (Campaign -> Ad Set -> Creative -> Ad)"]
    META -->|Ad Click + fbclid| LP["Landing Page / App (Meta Pixel + _fbp/_fbc)"]
    LP -->|Lead / Purchase + event_id| CAPI["Meta CAPI Connector (POST /pixel_id/events)"]
    META -->|6h Durable Sync| SYNC["workflows/meta-ads-sync.ts"]

    SYNC -->|X-Business-Use-Case-Usage check| INS["meta_insights_daily + kpi_snapshots"]
    INS -->|Fatigue / CPA / ROAS Check| OPT{"Bounded Optimizer"}
    OPT -->|CTR drop + Freq > threshold| PAUSE["pause_meta_ad (allow within policy)"]
    OPT -->|Needs new creative| MKT
    OPT -->|Needs budget raise| HOLD
    INS -->|evaluateTask + checkAndReplan| CEO
```

### 2.2 Sequence Diagram: Draft -> Gate -> Launch & CAPI Deduplication

```mermaid
sequenceDiagram
    autonumber
    actor Founder
    participant Agent as Marketing Agent
    participant Policy as checkPolicy + budget.ts
    participant WF as workflows/task-run.ts
    participant Meta as Meta Graph API (v27.0)
    participant Web as Product Web / CRM
    participant CAPI as Meta CAPI

    Agent->>Policy: draft_meta_ad_creative (non-public)
    Policy-->>Agent: allow (saved to content_items)
    Agent->>Policy: launch_meta_campaign(content_id, amount_usd)
    Policy->>Policy: Load content_items + check banned_phrases + check campaign budget_usd
    Policy-->>WF: require_approval (logs publish_gate event)
    WF->>Founder: Surface full ad text + daily_budget_usd on Overview
    WF->>WF: start approvalTimerWorkflow (durable sleep)
    Founder->>WF: Approve task
    WF->>Meta: POST /act_{id}/campaigns -> /adsets -> /adcreatives -> /ads
    Meta-->>WF: { campaign_id, adset_id, ad_id }

    Note over Web,CAPI: User converts after clicking ad (fbclid -> _fbc)
    Web->>Meta: Browser Pixel: Lead (event_id = "lead_987_179654")
    Web->>CAPI: Server webhook / CRM SQL event
    CAPI->>CAPI: Normalize + SHA-256 hash (em, ph, external_id)
    CAPI->>Meta: POST /{pixel_id}/events (same event_id, _fbp, _fbc)
    Meta->>Meta: Deduplicate within 48h window (retain first, enrich EMQ)
```

---

## 3. Detailed Design for Each Sub-Capability

### 3.1 Meta Marketing API Hierarchy, ODAX, Advantage+ & Bidding

#### Object Hierarchy
1. **Ad Account (`act_{ad_account_id}`):** Top-level billing, timezone, currency, and rate-limit boundary.
2. **Campaign (`POST /act_{id}/campaigns`):**
   - **ODAX Objectives (Mandatory):** Legacy objectives (`CONVERSIONS`, `LINK_CLICKS`) are deprecated. Must use ODAX enums: `OUTCOME_LEADS`, `OUTCOME_SALES`, `OUTCOME_TRAFFIC`, `OUTCOME_ENGAGEMENT`, `OUTCOME_APP_INSTALLS`, `OUTCOME_AWARENESS`.
   - **Special Ad Categories:** Must explicitly pass `special_ad_categories: []` (or `["HOUSING"]`, `["EMPLOYMENT"]`, `["CREDIT"]`, `["ISSUES_ELECTIONS_POLITICS"]` if applicable).
   - **Budgeting (CBO vs ABO):** Setting `daily_budget` or `lifetime_budget` at the Campaign level enables **Advantage+ Campaign Budget (CBO)**; setting it at the Ad Set level uses **Ad Set Budget Optimization (ABO)**.
   - **Currency Minor Units:** Meta API expects integer **cents** (minor units) for USD (e.g., `$50.00/day` = `5000`). Ai-CEO stores `budget_usd` and `amount_usd` in decimal USD; `lib/connectors/meta-ads.ts` must convert `Math.round(usd * 100)` and validate against minimum daily budgets.
3. **Ad Set (`POST /act_{id}/adsets`):**
   - Defines `optimization_goal` (e.g., `OFFSITE_CONVERSIONS`, `LEAD_GENERATION`, `LANDING_PAGE_VIEWS`), `billing_event` (`IMPRESSIONS`), `promoted_object` (`{ pixel_id, custom_event_type }`), and `targeting`.
   - **Advantage+ vs Manual Targeting:**
     - *Advantage+ Audience / Shopping:* Uses `targeting_optimization: "expanded_audience"` (or Advantage+ Shopping Campaign structure for `OUTCOME_SALES`), treating `flexible_spec` interests as ML suggestions rather than hard fences.
     - *Manual / Strict Targeting:* Uses explicit `geo_locations`, `age_min`/`age_max`, `custom_audiences` (CRM customer lists, website visitors, Lookalikes), and `excluded_custom_audiences` (e.g., exclude existing customers and `email_suppressions` equivalents).
   - **Bidding Strategies (`bid_strategy`):**
     - `LOWEST_COST_WITHOUT_CAP` (default; maximizes volume within budget).
     - `COST_CAP` (requires `bid_amount` in cents; targets average CPA).
     - `BID_CAP` (hard ceiling per auction event).
     - `LOWEST_COST_WITH_MIN_ROAS` (requires `roas_average_floor` for value-optimized campaigns).
4. **Ad Creative (`POST /act_{id}/adcreatives`) & Ad (`POST /act_{id}/ads`):**
   - Decoupled architecture: `AdCreative` stores `object_story_spec` (Page ID, primary text, headline, description, CTA, image/video hash, destination URL with UTM params) and Advantage+ standard enhancements (`image_expansion`, text optimization). `Ad` binds `adset_id` + `creative_id` + `status` (`PAUSED` on creation until verified, or `ACTIVE` upon founder approval).

### 3.2 Meta Conversions API (CAPI) & Deduplication

#### Endpoint & Payload
`POST https://graph.facebook.com/{version}/{pixel_id}/events`

```json
{
  "data": [
    {
      "event_name": "Lead",
      "event_time": 1796548200,
      "event_source_url": "https://rivah.example/demo",
      "action_source": "website",
      "event_id": "lead_a1b2c3d4_1796548200",
      "user_data": {
        "em": ["<sha256_lowercase_trimmed_email>"],
        "ph": ["<sha256_e164_phone>"],
        "external_id": ["<sha256_internal_contact_id>"],
        "fbc": "fb.1.1796548000.IwAR2x...",
        "fbp": "fb.1.1796547900.1234567890",
        "client_ip_address": "203.0.113.42",
        "client_user_agent": "Mozilla/5.0 ..."
      },
      "custom_data": {
        "currency": "USD",
        "value": 250.0,
        "content_name": "Discovery Call"
      }
    }
  ],
  "test_event_code": "TEST12345"
}
```

#### Deduplication & Event Match Quality (EMQ >= 8.0)
- **48-Hour Deduplication Rule:** Both the browser Meta Pixel and server CAPI must emit the exact same `event_name` and deterministic `event_id` (e.g., `lead_${contactId}_${epochSec}` or `purchase_${orderId}`). Meta deduplicates within a 48-hour window.
- **Normalization & SHA-256 Hashing (in `lib/connectors/meta-capi.ts`):**
  - `em`: lowercase, trim all whitespace, SHA-256 hex.
  - `ph`: strip symbols/spaces/leading zeros, enforce E.164 country code (e.g., `14155550123`), SHA-256 hex.
  - `fn`, `ln`, `ct`, `st`, `zp`, `country`: lowercase, trim, strip diacritics, SHA-256 hex.
  - **Do NOT hash** `fbc`, `fbp`, `client_ip_address`, `client_user_agent`.
- **CRM / Offline Feedback (`action_source: "system_generated"`):** When Ai-CEO's Sales agent moves a deal to `discovery` or `closed_won` (`lib/sales/stages.ts`), emit a server-side CAPI event (`Schedule` or `Purchase` with deal `value` and `currency: "USD"`) using the stored `fbc`/`fbp` and hashed `em`/`external_id` from `contacts`.
- **Sandbox/Staging Validation:** Include `test_event_code` when `is_sandbox = true` or in non-production environments; omit completely in production.

### 3.3 Authentication, Permissions, Rate Limits & Sandbox vs Live

#### Tokens & Permissions
- **System User Token (Recommended for Backend Automation):** Generated in Meta Business Portfolio for a System User assigned to the Ad Account and Pixel. Does not expire by default (unless configured) and avoids per-user 60-day token churn.
- **OAuth 2.0 Flow (For Multi-Tenant / External Founders):** If Ai-CEO manages external client ad accounts, use OAuth 2.0 requesting `ads_management`, `ads_read`, and `business_management`. Store encrypted tokens in a service-role-only table (mirroring `mcp_oauth` in `lib/mcp/oauth.ts`, read via `getServiceSupabase()`).
- **App Review & Access Tiers:**
  - Internal/own Business Portfolio accounts work in Development Mode without App Review.
  - External client accounts require **Meta App Review** (with screencasts) for `ads_management` / `ads_read` and **Business Verification**.
  - **Marketing API Access Tiers** (formerly AMSA): Apps start in **Limited Access** and graduate to **Full Access** after **500 Marketing API calls in 15 days** with a **< 15% error rate** over the last 500 calls.

#### Rate Limits & Dynamic Throttling
Meta enforces both **hourly Business Use Case (BUC)** quotas and a **300-second sliding-window Ad Account score**:
- **Hourly BUC (`ads_management` / `ads_insights`):**
  - *Limited Access:* `300 + 40 * active_ads` (`ads_management`); `600 + 400 * active_ads` (`ads_insights`).
  - *Full Access:* `100,000 + 40 * active_ads` (`ads_management`).
- **300-Second Score Trap:** Max score `60` (Limited) / `9,000` (Full). **`GET` reads cost 1 point; `POST`/`DELETE` writes cost 3 points.**
- **Header-Driven Backoff:** Every response includes `X-Business-Use-Case-Usage` JSON (`call_count`, `total_cputime`, `total_time`, `estimated_time_to_regain_access`). The connector must:
  1. Throttle/queue requests when `call_count >= 75` or `total_cputime >= 75`.
  2. Sleep for `estimated_time_to_regain_access` minutes on HTTP 429 / Error codes `4, 17, 32, 80000+` (never retry-storm, which spikes error rate >15% and blocks Full Access).
  3. Use **Async Insights** (`POST /act_{id}/insights` -> poll `report_run_id`) for multi-breakdown reporting to save CPU time points.

#### Sandbox vs. Live Ad Accounts
- **Dry-Run Mode (Ai-CEO Default):** Just like `lib/connectors/linkedin.ts`, if `META_SYSTEM_USER_TOKEN` or `META_AD_ACCOUNT_ID` is unset, `lib/connectors/meta-ads.ts` returns `{ dry_run: true, would_send: ... }` with zero network calls.
- **Meta Sandbox Ad Account:** Free, no payment method, zero real spend, used to validate payload schemas and mock insights. Tracked via `meta_ad_accounts.is_sandbox = true`.
- **Live Ad Account:** Requires founder toggle in `/connections`, active billing, and explicit Policy Engine approval.

### 3.4 Bounded Autonomous Optimization Loop

The autonomous optimization loop runs inside a durable workflow (`workflows/meta-ads-sync.ts`) on a 6-hour cadence, **strictly bounded by deterministic TypeScript rules and Ai-CEO's Policy Engine**:

1. **Statistical & Learning-Phase Guard:** Never evaluate or mutate an Ad Set within **72 hours of launch/edit** or with **< 1,000 impressions** (prevents learning-phase thrashing).
2. **Creative Fatigue Detection:** Flag an ad as `fatigued` when **all three** hold over a 14-day window:
   - Weekly frequency `> 2.5` (cold) or `> 7.0` (retargeting)
   - Link CTR declined `>= 25%` from its 7-day peak
   - CPM increased `>= 30%` above baseline
   - *Action:* Draft replacement creative (`draft_meta_ad_creative` -> `content_items`) and notify founder / queue for approval.
3. **Underperformer Pausing (`pause_meta_ad`):**
   - Trigger when an ad has spent `>= 2x` target CPL/CPA with `0` conversions, OR sustained CPL `> 1.5x` target for 72h+.
   - *Policy:* Pausing (`status: "PAUSED"`) is reversible and non-destructive; **deleting** (`DELETE`) is permanently blocked by `evaluateRules` (`/delete/i`).
4. **Budget Reallocation & Scaling (`update_meta_budget`):**
   - **Never auto-increase spend without founder approval.** Any `update_meta_budget` call that increases daily/lifetime budget triggers `require_approval` in `checkPolicy()`, creating a `needs_approval` task with `approvalTimerWorkflow`.
   - Even with founder approval, `rules.ts` enforces `max_daily_ad_spend_usd`, `max_campaign_budget_usd`, and `max_budget_increase_pct` (e.g., max +20% per 48h to avoid resetting Meta's learning phase).

---

## 4. How to Add This to Ai-CEO (Exact Integration Points)

### 4.1 Postgres Schema (`supabase/migrations/`)

Add a new migration (e.g., `supabase/migrations/00xx_meta_ads.sql`):

```sql
-- Connected Meta Ad Accounts (Sandbox & Live)
create table meta_ad_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  ad_account_id text not null, -- e.g. "act_123456789"
  pixel_id text,
  page_id text,
  currency text not null default 'USD',
  is_sandbox boolean not null default true,
  daily_spend_cap_usd numeric(10,2) not null default 50.00,
  access_tier text not null default 'limited' check (access_tier in ('limited', 'full')),
  status text not null default 'active' check (status in ('active', 'paused', 'disconnected')),
  created_at timestamptz not null default now(),
  unique (business_id, ad_account_id)
);

-- Encrypted System User / OAuth tokens (service-role only, mirroring mcp_oauth)
create table meta_tokens (
  ad_account_pk uuid primary key references meta_ad_accounts(id) on delete cascade,
  token_type text not null default 'system_user' check (token_type in ('system_user', 'oauth')),
  access_token text not null,
  expires_at timestamptz,
  scopes text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table meta_tokens enable row level security; -- No anon/authenticated policies; service role only

-- Mirror of Meta Campaign -> Ad Set -> Ad hierarchy linked to Ai-CEO campaigns
create table meta_campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  ad_account_pk uuid not null references meta_ad_accounts(id) on delete cascade,
  meta_campaign_id text not null unique,
  name text not null,
  objective text not null, -- ODAX: OUTCOME_LEADS, OUTCOME_SALES, etc.
  special_ad_categories text[] not null default '{}',
  buying_type text not null default 'AUCTION',
  daily_budget_usd numeric(10,2),
  lifetime_budget_usd numeric(10,2),
  status text not null default 'PAUSED',
  created_at timestamptz not null default now()
);

create table meta_ad_sets (
  id uuid primary key default gen_random_uuid(),
  meta_campaign_pk uuid not null references meta_campaigns(id) on delete cascade,
  meta_adset_id text not null unique,
  name text not null,
  optimization_goal text not null,
  bid_strategy text not null default 'LOWEST_COST_WITHOUT_CAP',
  bid_amount_usd numeric(10,2),
  daily_budget_usd numeric(10,2),
  targeting_mode text not null default 'advantage_plus' check (targeting_mode in ('advantage_plus', 'manual')),
  targeting_spec jsonb not null default '{}',
  status text not null default 'PAUSED',
  learning_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table meta_ads (
  id uuid primary key default gen_random_uuid(),
  meta_adset_pk uuid not null references meta_ad_sets(id) on delete cascade,
  content_item_id uuid references content_items(id) on delete set null,
  meta_creative_id text not null,
  meta_ad_id text not null unique,
  status text not null default 'PAUSED',
  fatigue_state text not null default 'healthy' check (fatigue_state in ('healthy', 'watch', 'fatigued')),
  created_at timestamptz not null default now()
);

-- Daily insights cache (populated by workflows/meta-ads-sync.ts)
create table meta_insights_daily (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  meta_ad_id text not null,
  date_start date not null,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  spend_usd numeric(10,2) not null default 0,
  leads int not null default 0,
  purchases int not null default 0,
  purchase_value_usd numeric(10,2) not null default 0,
  ctr numeric(6,4) not null default 0,
  cpc_usd numeric(10,2) not null default 0,
  cpm_usd numeric(10,2) not null default 0,
  frequency numeric(6,2) not null default 0,
  synced_at timestamptz not null default now(),
  unique (meta_ad_id, date_start)
);

-- CAPI outbound log for deduplication & EMQ auditing
create table meta_capi_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  event_id text not null,
  event_name text not null,
  action_source text not null,
  contact_id uuid references contacts(id) on delete set null,
  value_usd numeric(10,2),
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  meta_trace_id text,
  error_detail text,
  created_at timestamptz not null default now(),
  unique (business_id, event_id, event_name)
);
```

Also extend `content_items.kind` (planned in `docs/departments/marketing.md` §11) to include `'ad_creative'`.

### 4.2 `REGISTRY` Tools (`lib/agents/registry.ts`)

Add the following tools under `REGISTRY.marketing.tools` (or a dedicated `growth` department entry if split later):

| Tool Name | `public` | Params Shape | Behaviour |
| :--- | :--- | :--- | :--- |
| `draft_meta_ad_creative` | `false` | `{campaign_id?, headline, primary_text, description?, cta, destination_url, media_url?}` | Saves draft to `content_items` (`kind = 'ad_creative'`, `status = 'draft'`). Never calls Meta API. |
| `launch_meta_campaign` | **`true`** | `{content_id, campaign_id?, objective, daily_budget_usd, amount_usd, targeting_mode?, countries?}` | Enforces Publish Gate (`content_id` required), checks `amount_usd` / `daily_budget_usd` caps, requires founder approval, creates `PAUSED` or `ACTIVE` Campaign -> Ad Set -> Creative -> Ad. |
| `update_meta_budget` | **`true`** | `{meta_campaign_id, new_daily_budget_usd, amount_usd, reason}` | Always requires founder approval for budget increases; checks `max_budget_increase_pct` and campaign remaining budget. |
| `pause_meta_ad` | `false` | `{meta_ad_id, reason}` | Sets ad status to `PAUSED` (never `DELETE`) when fatigue/CPA thresholds trip. Logs `meta_ad_paused` event. |
| `sync_meta_insights` | `false` | `{date_preset?}` | Pulls insights into `meta_insights_daily` and updates `kpi_snapshots`. |

### 4.3 Policy Engine, Publish Gate & Spend Caps (`lib/policy/`)

1. **`lib/policy/rules.ts` (`limitsHit`):**
   Currently `limitsHit` inspects `max_amount_usd`, `max_recipients_per_day`, and `banned_phrases`. Extend `limitsHit` to support paid-media guardrails:
   - `max_daily_ad_spend_usd`: Denies/holds if `params.daily_budget_usd > max_daily_ad_spend_usd`.
   - `max_budget_increase_pct`: Holds/denies if proposed budget delta exceeds percentage ceiling (e.g., `20%`).
   - `delete` protection: Existing `if (/delete/i.test(action.tool)) return { decision: "deny", ... }` guarantees agents can never delete Meta campaigns/ads/historical data.
2. **`lib/policy/check.ts` (Publish Gate):**
   Because `launch_meta_campaign` has `public: true`, `checkPolicy` automatically:
   - Requires `params.content_id` pointing to `content_items` (denies if missing: `"no saved draft to check before publishing"`).
   - Scans `headline + primary_text` against `banned_phrases` (from messaging house never-say list).
   - Updates `content_items.status` (`blocked` | `in_review` | `approved`) and inserts a `publish_gate` event.
3. **`lib/policy/budget.ts` (Separating LLM Spend from Ad Spend):**
   Keep `todaySpendUsd()` / `DAILY_COST_CAP_USD = 5` strictly for `llm_call` events so an ad budget never blocks CEO/agent reasoning, and add `adSpendBlockedReason(businessId, proposedDailyUsd, campaignId?)` which sums:
   - Active `meta_campaigns.daily_budget_usd` vs `meta_ad_accounts.daily_spend_cap_usd`.
   - Cumulative `meta_insights_daily.spend_usd` for `campaign_id` vs `campaigns.budget_usd`.

### 4.4 Durable Workflows (`workflows/`)

- **`workflows/meta-ads-sync.ts`:**
  - `"use workflow"` triggered on a 6-hour schedule (or manual sync button on `/campaigns`).
  - Step 1 (`syncInsightsStep`): Calls `lib/connectors/meta-ads.ts` (honoring `X-Business-Use-Case-Usage`), upserts `meta_insights_daily`, writes `kpi_snapshots` (`ad_spend_usd`, `paid_leads`, `paid_cpl_usd`, `roas`).
  - Step 2 (`flushCapiStep`): Drains `meta_capi_events` where `status = 'queued'` in batches of up to 1,000 events.
  - Step 3 (`evaluateOptimizationStep`): Runs deterministic fatigue/CPA checks; pauses clear underperformers (`>= 2x` target CPL, `0` conversions, `>= 72h` post-launch) and creates `queued` tasks for `draft_meta_ad_creative` when ads hit `fatigued`.
- **`workflows/task-run.ts` & `workflows/campaign.ts`:**
  - `launch_meta_campaign` and `update_meta_budget` naturally pause on `needs_approval` and start `approvalTimerWorkflow(taskId)` (`lib/policy/approvals.ts`).
  - `campaignMidpoint` and `campaignReadout` read `meta_insights_daily.spend_usd` alongside `llm_call` cost for accurate ROI readouts.

### 4.5 Connectors & UI Pages

- **`lib/connectors/meta-ads.ts` & `lib/connectors/meta-capi.ts`:**
  - Follow `lib/connectors/linkedin.ts` dry-run convention when tokens/env vars are absent.
  - Implement SHA-256 PII normalization, `X-Business-Use-Case-Usage` parsing, and USD-to-cents conversion.
- **UI Pages (`app/`):**
  - `/connections`: Connect Meta Ad Account (System User token or OAuth), toggle `is_sandbox`, set `pixel_id` and `test_event_code`.
  - `/rules`: Configure `daily_spend_cap_usd`, `max_budget_increase_pct`, and `banned_phrases` for ad copy.
  - `/campaigns`: Display Meta campaign hierarchy, spend vs `campaigns.budget_usd`, CTR/CPC/CPL/Frequency, CAPI EMQ status, and fatigue badges.
  - `/` (Overview): Full-text approval cards showing ad headline, primary text, CTA, destination URL, and proposed daily spend in USD.

---

## 5. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Root Cause | Code-Enforced Guardrail |
| :--- | :--- | :--- |
| **Runaway Ad Spend** | LLM hallucinates `$5,000/day` or cents/USD mismatch | `adSpendBlockedReason()` checks `daily_spend_cap_usd` & `campaigns.budget_usd`; `launch_meta_campaign` & `update_meta_budget` require founder approval; connector converts USD -> integer cents in one tested helper. |
| **Compliance / Policy Violation** | Unsubstantiated claims, Special Ad Category omission | `checkPolicy()` scans `content_items` against `banned_phrases` and claims library; `special_ad_categories` is an explicit required enum on `meta_campaigns`. |
| **Learning-Phase Thrashing** | Optimizer pauses/edits ads after 4 hours on 50 impressions | Optimizer enforces `age >= 72h` AND `impressions >= 1000` before any pause/fatigue action. |
| **Duplicate Pixel + CAPI Counting** | Missing or mismatched `event_id` | Deterministic `event_id` generated once at capture, persisted in `meta_capi_events` with `UNIQUE (business_id, event_id, event_name)`. |
| **Rate Limit / Error-Rate Lockout** | Polling loop or retry storm (>15% errors blocks Full Access) | Parse `X-Business-Use-Case-Usage` on every call; throttle at `75%`; honor `estimated_time_to_regain_access`; use Async Insights for reports. |
| **API Version Sunset** | Hardcoded deprecated version (e.g., `v22.0` in 2026) | `META_GRAPH_API_VERSION` env/config with active version (`v27.0`) and health-check warning in `/connections`. |
| **Accidental Live Spend in Dev** | Testing against live `act_` ID | `is_sandbox = true` default on `meta_ad_accounts`; dry-run when credentials unset; `test_event_code` required in sandbox CAPI calls. |

---

## 6. Phased Implementation Roadmap (MVP -> Production)

| Phase | Scope | Key Deliverables | Verification Criteria |
| :--- | :--- | :--- | :--- |
| **Phase 0: Foundation & Dry-Run** | Schema + dry-run connectors | `00xx_meta_ads.sql`, `lib/connectors/meta-ads.ts`, `lib/connectors/meta-capi.ts` | Connectors return deterministic `dry_run: true` payloads with USD->cents conversion unit tests (`*.check.mjs`). |
| **Phase 1: Governance & Registry** | Policy Engine + `REGISTRY` tools | `draft_meta_ad_creative`, `launch_meta_campaign`, `update_meta_budget`, `pause_meta_ad`; `rules.ts` & `budget.ts` extensions | `rules.check.mjs` proves: missing `content_id` denies, `banned_phrases` denies, `delete` denies, spend increase requires approval. |
| **Phase 2: Sandbox & CAPI Loop** | Meta Sandbox + CAPI deduplication | `/connections` Meta setup, SHA-256 PII normalizer, `event_id` deduplication, `test_event_code` | Events appear in Meta Events Manager **Test Events** with deduplication active and **EMQ >= 8.0**. |
| **Phase 3: Durable Sync & Optimizer** | Insights polling + bounded actions | `workflows/meta-ads-sync.ts`, fatigue detector, auto-pause underperformers, `/campaigns` UI metrics | Simulated 14-day fatigue dataset triggers `pause_meta_ad` + replacement draft task without raising spend. |
| **Phase 4: Production & App Review** | Live accounts & Full Access tier | Business Verification, App Review screencasts (if multi-tenant), 500 calls/15d `<15%` error rate | Live campaign launched from founder-approved brief; `kpi_snapshots` and `campaignReadout` match Meta Ads Manager totals. |

---

## 7. Sources & References

1. **Meta Marketing API & ODAX / Advantage+:** Meta for Developers — Marketing API Versioning & Changelog (`v22.0`–`v27.0` release/sunset schedule) and Outcome-Driven Ad Experiences (ODAX) / Advantage+ Shopping & Audience specs.
2. **Meta Conversions API (CAPI):** Meta for Developers — Conversions API (`POST /{pixel_id}/events`), Event Deduplication (`event_id` + 48h window), and Event Match Quality (EMQ 8.0+ target, SHA-256 normalization, `_fbp`/`_fbc`).
3. **Rate Limits & Access Tiers:** Meta for Developers — Business Use Case (BUC) Rate Limits (`X-Business-Use-Case-Usage`), 300-second Ad Account scoring (1pt read / 3pt write), and Marketing API Access Tiers (Limited -> Full Access at 500 calls/15d, `<15%` error rate).
4. **WordStream / LocaliQ Benchmarks (2025–2026):** Facebook Ads Benchmarks for Traffic (`1.71%–1.93%` CTR, `$0.60–$0.70` CPC) and Leads (`2.59%–2.70%` CTR, `$1.80–$1.92` CPC, `7.72%–8.54%` CVR, `$27.39–$27.66` CPL).
5. **B2B SaaS Meta Ads Benchmarks (2025–2026):** SaaS Hero, Aimers, Lunio, and GrowthSpree aggregated B2B SaaS benchmarks (Cold CTR `0.6%–1.5%`, Retargeting CTR `1.2%–2.5%+`, CPL `$40–$150+`, CPA/SQL `$250–$900+`, Lead-to-SQL `15%–41%`, retargeting frequency cliff `>7.0/wk` with `28%–40%` CTR drop, 14–30 day creative lifespan).

# Campaign Management, Automated Scheduling & GA4 Analytics Specification

**Status:** Architecture & Implementation Specification  
**Target Codebase:** Ai-CEO (`f:\Ai-CEO`)  
**Scope:** Content Planning & Calendars, Durable Post Scheduling, UTM Taxonomy, Google Analytics 4 (GA4 Data API v1 + Measurement Protocol) Ingestion, and Real-Data Campaign Evaluation.

---

## Implementation Status (as of 2026-12-11)

This spec is partly built. The Planner & Scheduler Bot (`scheduler`) has its tools; the Meta Ads & Analytics Bot (`analytics`) still has none.

**Built**
- **Planner & Scheduler Bot (`lib/tools/scheduler.ts`, skill `lib/marketing/skills/scheduler.md`):** `plan_content_calendar` (plans topics and queues one writing task per piece), `schedule_content` (next free weekday slot within the channel cap, with UTM links) and `review_calendar`. Time zone, cap, slot and UTM rules are pure code in `lib/marketing/calendar.ts` (`calendar.check.mjs`).
- **Due posts (`lib/marketing/due.ts`, `POST /api/marketing/schedule/due`):** sends posts whose time has come through the publish gate to the founder. It always asks first. On the hosted app the 15-minute sweep (`lib/jobs/sweep.ts`) also queues due posts, once per booking and only for approval; the button still works anywhere. Posting hours come from recorded results (`lib/marketing/best-times.ts`), with preset hours until there are enough.
- **Campaigns:** the `campaigns` table (`20261124100000_campaigns.sql`, plus `tier`, `segment`, `pillar`, `no_result_value` in `20261124110000_campaign_flow.sql`). The brief / approve / midpoint / readout flow is in `lib/campaigns/flow.ts` and `lib/campaigns/math.ts`, run durably by `campaignWorkflow` (`workflows/campaign.ts`). The `/campaigns` page and `app/api/campaigns/*` sit on top. `content_items.campaign_id` already exists.
- **Scheduling metadata:**
  - `20261207010000_marketing_workspace.sql` adds `content_items.scheduled_for`, `utm_params` and `idempotency_key`, plus `marketing_department_settings` (`timezone`, `channel_caps`, spend caps).
  - The planner UI (`components/marketing/planner-scheduler.tsx`) and `app/api/marketing/schedule/route.ts` create and move posts by hand. They set `scheduled_for`, `post_format`, media URLs and a manual `idempotency_key`.
- **Frequency limits:** enforced in code inside the publish tools: `publish_social_post` allows 2 posts per channel per UTC day and `publish_article` 2 per day (`lib/tools/marketing.ts`). The saved `channel_caps` are shown in the UI but not read by the publish tools.
- **GA4 / GSC credential forms:** in `lib/marketing/connector-schemas.ts`, saved to `department_connections`; there is no live test.
- **KPIs:** ingested by hand, from CSV or by webhook (`lib/kpis/ingest.ts`, `IntakeSource = "manual" | "csv" | "webhook"`). Task evaluation still uses `simulateKpiEffect` (`lib/world/simulate.ts`, via `lib/agents/evaluator.ts`).

**Not built yet**
- **Tools:** `sync_ga4_metrics`.
- **Code:** `workflows/publish.ts`, `workflows/analytics.ts`, `lib/connectors/ga4.ts`, the Measurement Protocol, and the `app/api/integrations/ga4/*` / `app/api/analytics/sync` routes.
- **Scheduled publishing:** nothing publishes at `scheduled_for` yet.
- **Schema:** `businesses.timezone` (the timezone lives in `marketing_department_settings`), `content_role`, `depends_on_id`, `attempt_count`, `last_error`, the `publishing` / `failed` statuses, the `ga4_connections` and `campaign_metrics` tables, and the `contacts.ga_client_id` / `ga_session_id` columns.

---

## 1. Executive Overview & Real-World Benchmarks

Ai-CEO already has a strong foundation for campaign governance:
- **Campaign Lifecycle (`lib/campaigns/flow.ts`, `workflows/campaign.ts`):** Draft brief (`BriefSchema` with `tier`, `segment`, `pillar`, `no_result_value`) → Founder approval (captures `baseline_value` and creates an `objectives` row) → CEO task planning (`planForObjective`) → Durable `sleep` to `midpoint` and `end_date` → Deterministic readout (`campaignReadout`) and `lessons` extraction.
- **Publish Gate (`lib/policy/check.ts`, `lib/policy/scopes.ts`):** Every `public: true` tool in `REGISTRY` (`lib/agents/registry.ts`) must reference a saved `content_items` row, pass banned-phrase/policy checks, and route through founder/expert-reviewer approval before execution.
- **KPI Intake (`lib/kpis/ingest.ts`, `lib/kpis/intake.ts`):** Validates and inserts `kpi_snapshots` from `manual`, `csv`, or `webhook` sources.

However, **three critical production gaps** remain:
1. **No Content Calendar or Dependency Graph:** `content_items` has no `scheduled_for`, `timezone`, `utm_params`, or `depends_on_id` fields, and there is no tier-based asset checklist generator or cadence/pillar-balance enforcement.
2. **No Durable Post Scheduling:** Publishing tools (`publish_social_post`, `send_newsletter`, `publish_article`) execute immediately upon approval with no timezone-aware send windows, frequency capping, or idempotent retry queues.
3. **Simulated KPIs Instead of Real Analytics:** `evaluateTask` (`lib/agents/evaluator.ts`) calls `simulateKpiEffect` (`lib/world/simulate.ts`), which nudges `kpi_snapshots` by `0.4–0.8x` of the CEO's predicted delta plus random noise. `campaignMidpoint` and `campaignReadout` then read those simulated snapshots rather than real GA4 acquisition, engagement, and conversion data.

### Empirical Industry Benchmarks (2025–2026)

| Domain | Benchmark / Limit | Operational Impact for Ai-CEO | Source |
| :--- | :--- | :--- | :--- |
| **B2B SaaS Multi-Touch Attribution** | Buying committees average **6–8 stakeholders**; closed-won deals involve **12–25 interactions** across **3–5 channels**; **40–50%** of pipeline is "dark social" (DMs, Slack, podcasts). | GA4 last-touch alone under-credits content. Pair GA4 UTM attribution with CRM self-reported attribution and multi-touch snapshots. | [GrowthSpree](https://www.growthspreeofficial.com/), [The Growth Syndicate](https://thegrowthsyndicate.com/) |
| **Content & Social Cadence** | Long-form: **1–2 pieces/week** (~1,300–1,400 words). LinkedIn Company: **2–5 posts/week**; Exec/Founder profiles: **2–3 posts/week** (3x–5x reach). Short-form video: **1–2 clips/week**. Paid ad cap: **5–8 impressions/user/month**. | Default frequency caps: max **2 social posts/channel/day** (per `docs/departments/marketing.md` §7), min **4h spacing**, and **1 pillar asset → 3 social + 1 newsletter** atomization. | [Distribution.ai](https://distribution.ai/), [UseCarly](https://usecarly.com/), [ThinkPod](https://thinkpodagency.com/) |
| **GA4 Data API v1 Quotas (Standard)** | **200,000** core tokens/property/day; **40,000**/property/hour; **14,000**/project/property/hour; **10** concurrent requests; **250,000** max rows/request; daily reset at **midnight PST/PDT**. Exceeding returns `429 Resource Exhausted`. | Sync GA4 incrementally once per day (plus on-demand campaign readouts), cache responses in Postgres, and avoid high-cardinality unaggregated queries. | [Google Analytics Data API Quotas](https://developers.google.com/analytics/devguides/reporting/data/v1/quotas) |
| **GA4 Measurement Protocol** | Max **25 events/request**, event name **≤ 40 chars**, payload **< 130 kB**. Production `/mp/collect` returns `204 No Content` **even on schema errors**. Backdated events **> 72 hours** risk dropping session attribution. | Always validate payloads against `/debug/mp/collect` in CI/staging, capture `_ga` `client_id` + `session_id` at lead capture, and stream CRM stage events within 72h. | [GA4 Measurement Protocol](https://developers.google.com/analytics/devguides/collection/protocol/ga4), [Jobair Mahmud](https://jobairmahmud.com/) |
| **Ai-CEO Campaign Targets** | **≥ 70%** of target gap closed (`HIT_PCT = 70`) = hit; **< 35%** or below `no_result_value` at midpoint = off-track escalation pitch. | Midpoint and readout workflows (`workflows/campaign.ts`) must query freshly synced GA4 `kpi_snapshots` and `campaign_metrics` before evaluating. | `lib/campaigns/math.ts`, `docs/departments/marketing.md` |

---

## 2. Target Architecture & End-to-End Pipeline

The target architecture connects **Strategy** (`campaigns` + `messaging` doc) → **Planning** (tier-based calendar & UTM generation) → **Governance** (`checkPolicy` Publish Gate + frequency caps) → **Execution** (`workflows/publish.ts` durable sleep & idempotent connectors) → **Measurement** (GA4 Measurement Protocol + Data API v1 ingestion into `kpi_snapshots` and `campaign_metrics`) → **Evaluation** (`campaignMidpoint`, `campaignReadout`, `evaluateTask`).

### End-to-End Architecture Flowchart

```mermaid
flowchart TD
    A["Founder Approves Campaign (lib/campaigns/flow.ts)"] --> B["CEO Plans + build_campaign_calendar"]
    B --> C["content_items + content_calendar_slots (Tier 1-3, Pillar, Segment, UTM)"]
    C --> D{"Publish Gate (lib/policy/check.ts)"}
    D -- "Banned phrase / Missing proof" --> E["status = blocked (publish_gate event)"]
    D -- "Needs Founder / Expert Review" --> F["status = in_review (Overview Approval Card)"]
    F -- "Approved" --> G["schedule_content_post -> workflows/publish.ts"]
    D -- "Allowed (e.g. Tier 3 auto)" --> G

    G --> H["Durable sleep(scheduled_for) in Vercel Workflow"]
    H --> I{"Pre-Publish Guard: Frequency Cap + Parent Dependency + Still Approved?"}
    I -- "Conflict / Cap Hit" --> J["Shift to Next Send Window & Re-sleep"]
    I -- "Clear" --> K["Idempotent Connector Publish (LinkedIn / Resend / WordPress / Community)"]
    K --> L["status = published, published_url saved"]

    L --> M["User Clicks UTM-Tagged Link -> Website"]
    M --> N["Browser GA4 + _ga client_id Captured on Lead/Form"]
    N --> O["Sales Pipeline / CRM Stage Events -> GA4 Measurement Protocol (/mp/collect)"]

    P["workflows/analytics.ts (Daily Cron + Readout Trigger)"] --> Q["GA4 Data API v1 (runReport)"]
    Q --> R["ingestKpis(..., 'ga4') -> kpi_snapshots & campaign_metrics"]
    R --> S["workflows/campaign.ts (Midpoint & Readout) + evaluateTask"]
    S --> T["campaigns.readout + lessons + CEO Replan"]
```

### Durable Publish & GA4 Attribution Sequence

```mermaid
sequenceDiagram
    autonumber
    participant F as Founder / Marketing
    participant Policy as Publish Gate (lib/policy/check.ts)
    participant WF as workflows/publish.ts
    participant Conn as Connector (LinkedIn/WP/Email)
    participant GA4 as GA4 (MP + Data API v1)
    participant DB as Supabase (kpi_snapshots / campaigns)

    F->>Policy: Approve content_item (status: in_review -> approved)
    Policy->>WF: start(scheduledPublishWorkflow, [contentId])
    WF->>WF: sleep(until scheduled_for in business.timezone)
    WF->>DB: Claim row WHERE status='approved' -> 'publishing' (idempotency_key)
    WF->>Conn: Execute publish with UTM-tagged URL
    Conn-->>DB: status='published', published_url, published_at
    Note over Conn,GA4: Visitors click UTM link; _ga client_id stored on contact
    DB->>GA4: POST /mp/collect (qualified_lead / discovery_call / closed_won)
    Note over WF,GA4: Daily sync & campaign readout trigger
    WF->>GA4: POST properties/{id}:runReport (sessionSourceMedium, sessionCampaignName, keyEvents)
    GA4-->>DB: ingestKpis(points, 'ga4') -> kpi_snapshots + campaign_metrics
    DB->>DB: campaignMidpoint() / campaignReadout() computes deterministic facts
```

---

## 3. Detailed Design for Each Sub-Capability

### 3.1 Content Planning & Calendar

#### A. Tier-Based Campaign Templates
`BriefSchema` in `lib/campaigns/flow.ts` already defines `tier` (`1 | 2 | 3`), `segment`, `pillar`, `channels`, and `end_date`. Extending `docs/departments/marketing.md` §4, approving a campaign automatically scaffolds a **tier-appropriate asset checklist**:

| Tier | Trigger | Required Deliverables | Default Channels | Approval Policy |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1** | New product, new segment, or pricing change | 1 Hero asset (article/landing page), 1 PR draft, 3–5 LinkedIn posts, 1 newsletter feature, 1 sales battlecard (`documents` `playbook`) | `wordpress`, `linkedin`, `email`, `press` | Founder approves campaign + every public asset; Expert Reviewer if `profile.regulated = true` |
| **Tier 2** | Meaningful feature for existing segment | 1 Hub piece, 2–3 LinkedIn posts, 1 newsletter inclusion | `wordpress`, `linkedin`, `email` | Founder approves campaign + public assets |
| **Tier 3** | Small improvement / changelog | 1 changelog/Hub note, 1 social post | `linkedin` | Marketing agent within rules (auto-schedule eligible after 20 clean gate passes, if founder enables) |

#### B. Multi-Channel Content Calendar, Cadence & Pillar Mapping
Every `content_items` row tied to a calendar slot must specify:
- **Content Role (`content_role`):** `hero` (major launch), `hub` (recurring weekly/bi-weekly), or `help` (evergreen SEO/FAQ).
- **Strategy Linkage (`segment`, `pillar`):** Inherited from `campaigns` or validated against the active `messaging` document. Per `docs/departments/marketing.md` §4, drafts missing a `segment` and `pillar` are rejected at creation.
- **Pillar Balance Rule:** Within any rolling 7-day window, no single pillar may exceed **50%** of scheduled Hub/Social slots (prevents topic tunnel vision).
- **Dependency Mapping (`depends_on_id`):** Atomized distribution posts (e.g., LinkedIn posts, newsletter blurbs) reference the `id` of their parent Hero/Hub `content_items` row (`article`). `workflows/publish.ts` refuses to publish a child post until the parent has `status = 'published'` and a non-null `published_url` (so social posts never go live with broken/missing article links).

#### C. UTM Taxonomy & Auto-Tagging (`lib/marketing/utm.ts`)
To prevent GA4 `(Unassigned)` channel bloat and case-sensitive source fragmentation:
1. **Strict Formatting:** All UTM values are normalized in code via `slugify`: **lowercase only**, **hyphens (`-`)** for spaces, no trailing domains (e.g., `linkedin`, not `LinkedIn.com`).
2. **GA4 Default Channel Grouping Alignment (`utm_medium` enum):**
   - `organic-social` (LinkedIn/X/Bluesky organic posts → maps to *Organic Social*)
   - `paid-social` (sponsored social → maps to *Paid Social*)
   - `email` (Resend newsletters/lifecycle → maps to *Email*)
   - `cpc` (paid search, only if not using `gclid` auto-tagging → maps to *Paid Search*)
   - `referral` (community replies, partner links → maps to *Referral*)
3. **Standardized Parameter Mapping:**
   - `utm_source`: channel/platform (`linkedin`, `newsletter`, `discord`, `slack`, `x`)
   - `utm_medium`: enum above
   - `utm_campaign`: `campaigns.slug` or normalized `campaigns.name` (e.g., `q4-food-delivery-launch`)
   - `utm_content`: `{content_role}-{content_item_id_short}` (e.g., `hub-a1b2c3d4`)
   - `utm_term`: optional target SEO keyword or segment slug
4. **Guardrails:** Never attach UTMs to internal website links (preserves original session attribution); never overwrite `gclid` or `msclkid` on paid search URLs.

---

### 3.2 Automated Post Scheduling

#### A. Durable Workflow Scheduling (`workflows/publish.ts`)
Ai-CEO uses Vercel `workflow` (`"use workflow"` / `"use step"`), which already powers `workflows/campaign.ts` and `workflows/task-run.ts`. Scheduled publishing follows the exact same durable pattern:
1. When a `content_item` is approved (via `resolveApproval` or auto-approval for allowed Tier 3), if `scheduled_for` is in the future, start `scheduledPublishWorkflow(contentId)`.
2. The workflow executes `await sleep(scheduledForDate)` — durable, zero compute cost while waiting, survives server restarts.
3. On wake, `publishStep(contentId)` runs inside `"use step"`.

#### B. Timezone-Aware Send Windows
- Add `timezone text NOT NULL DEFAULT 'UTC'` (IANA identifier, e.g., `America/New_York`, `Asia/Kolkata`) to `businesses`.
- Define default optimal B2B send windows per channel (configurable per business in `businesses.profile` or `channel_schedules`):
  - **LinkedIn:** Tue–Thu `08:30–10:30` local time (secondary window `12:00–13:00`).
  - **Newsletter (`email`):** Tue or Thu `09:00–11:00` local time.
  - **WordPress (`article`):** Mon–Thu `07:00–09:00` local time (indexed before social atomization windows).
- A pure helper `nextAvailableSlot(channel, desiredAt, timezone, existingSlots)` computes the exact UTC `timestamptz` for `scheduled_for`.

#### C. Queue, Retry & Idempotency
- **Idempotency Key:** Computed deterministically before insert/schedule:
  `idempotency_key = sha256("${businessId}:${channel}:${contentId}:${scheduledDateBucket}")`.
- **Atomic Claim:** Before calling any external connector (`postToLinkedIn`, `sendNewsletterEmails`, `createWordPressPost`), `publishStep` executes an atomic Postgres update:
  ```sql
  UPDATE content_items
  SET status = 'publishing', attempt_count = attempt_count + 1
  WHERE id = $1 AND status = 'approved'
  RETURNING *;
  ```
  If 0 rows return (already published, cancelled, or paused), the workflow exits cleanly as a no-op.
- **Retry & Dead-Letter:** Transient HTTP `429` or `5xx` errors from LinkedIn/Resend/WordPress throw inside `"use step"` (leveraging Vercel Workflow's automatic step retry with exponential backoff) up to `max_attempts = 3`. Permanent `4xx` errors (e.g., `401` revoked token, `422` invalid payload) mark `status = 'failed'`, record `last_error`, emit a `publish_failed` event, and call `notify()`.

#### D. Conflict Resolution & Frequency Capping
Enforced in **two places**: at schedule-assignment time (`nextAvailableSlot`) and right before execution (`publishStep`):
- **Daily Channel Cap:** Default `2` posts/channel/day for `social` (`docs/departments/marketing.md` §7), `1` broadcast/week for `newsletter` (unless overridden in `policies.limits.max_posts_per_day`).
- **Minimum Spacing:** At least `4 hours` between two social posts on the same channel.
- **Auto-Shift:** If a slot violates the cap or spacing, `publishStep` shifts `scheduled_for` to the next open window, updates `content_items.scheduled_for`, and re-enters `sleep(nextSlot)` (up to 72h max drift before alerting the founder).

---

### 3.3 Performance Tracking via Google Analytics (GA4)

#### A. Authentication & Credential Storage
Support two auth modes in `analytics_connections` (protected by service-role RLS, mirroring `mcp_oauth` in `lib/mcp/oauth.ts`):
1. **OAuth2 (`https://www.googleapis.com/auth/analytics.readonly`):** Founder clicks "Connect Google Analytics" on `/connections` → PKCE OAuth2 flow stores `access_token`, `refresh_token`, `expires_at`, and selected `property_id` (`properties/123456789`) in `ga4_connections` via `getServiceSupabase()`.
2. **Service Account (Headless / CI / Server-to-Server):** Stores encrypted Service Account JSON key (`client_email`, `private_key`) or references `GOOGLE_APPLICATION_CREDENTIALS` env var to mint short-lived JWTs for `https://oauth2.googleapis.com/token`.

#### B. GA4 Data API v1 (`runReport`) Design
Endpoint: `POST https://analyticsdata.googleapis.com/v1beta/properties/{propertyId}:runReport`

**1. Company-Wide Weekly KPI Sync Query** (feeds `kpi_snapshots` via `ingestKpis`):
- **Date Range:** Rolling last 7 complete days (`7daysAgo` to `yesterday`) + `today` partial if needed, grouped by `date`.
- **Dimensions:** `date`, `sessionDefaultChannelGroup`
- **Metrics:** `sessions`, `engagedSessions`, `keyEvents` (fallback/alias `conversions` for older API projects)
- **Organic Search Note:** Filter `sessionDefaultChannelGroup == "Organic Search"` for `organic_clicks_per_week` (or join Search Console connector when available) and `keyEvents` for `organic_leads_per_week`.

**2. Campaign & Content Attribution Query** (feeds `campaign_metrics`):
```json
{
  "dateRanges": [{ "startDate": "2026-11-01", "endDate": "2026-11-30" }],
  "dimensions": [
    { "name": "sessionCampaignName" },
    { "name": "sessionSourceMedium" },
    { "name": "landingPagePlusQueryString" }
  ],
  "metrics": [
    { "name": "sessions" },
    { "name": "engagedSessions" },
    { "name": "keyEvents" }
  ],
  "dimensionFilter": {
    "filter": {
      "fieldName": "sessionCampaignName",
      "stringFilter": { "matchType": "EXACT", "value": "q4-food-delivery-launch" }
    }
  },
  "limit": 10000
}
```

**3. Quota & Cardinality Safeguards:**
- Standard GA4 properties allow **200,000 tokens/day**, **40,000 tokens/hour/property**, **14,000 tokens/hour/project/property**, and **10 concurrent requests** (resetting at midnight PST/PDT).
- **Mitigation:** Strip non-UTM query parameters (e.g., `fbclid`, `gclid`, session tokens) when aggregating `landingPagePlusQueryString` in Postgres to avoid `(other)` row thresholding; cache report payloads in `ga4_report_cache` for 6 hours; serialize requests (max 2 concurrent) with exponential backoff on `429 Resource Exhausted`.

#### C. GA4 Measurement Protocol (Server-Side CRM & Funnel Events)
Web GA4 tags only see top-of-funnel pageviews and form submits. Downstream B2B SaaS milestones (`qualified_leads_per_week`, `discovery_calls_per_week`, `win_rate`, `revenue_booked_usd`) happen in Ai-CEO's Sales pipeline (`lib/sales/pipeline.ts`).
1. **Capture `client_id` & `session_id`:** Website lead/demo forms extract `_ga` cookie (`GA1.2.<client_id>`) and `ga_session_id`, storing them on `contacts.ga_client_id` and `contacts.ga_session_id`.
2. **Server-Side Event Dispatch (`lib/connectors/ga4.ts`):** When `update_deal_stage` (`lib/tools/sales.ts`) moves a deal to `discovery`, `proposal`, or `closed_won`:
   - Build payload (≤ 25 events, event name ≤ 40 chars, < 130 kB):
     ```json
     {
       "client_id": "123456789.1711111111",
       "events": [{
         "name": "discovery_call_booked",
         "params": {
           "session_id": "1711111111",
           "engagement_time_msec": "100",
           "currency": "USD",
           "value": 5000
         }
       }]
     }
     ```
   - **Validation:** In non-production or dry-run tests, POST to `https://www.google-analytics.com/debug/mp/collect?measurement_id=...&api_secret=...` and assert `validationMessages.length === 0` (because production `/mp/collect` returns `204 No Content` even for malformed payloads).
   - **EU Residency:** If `businesses.profile.region === 'EU'`, route to `https://region1.google-analytics.com/mp/collect`.
   - **72-Hour Constraint:** Only attach `session_id` / backdate `timestamp_micros` within 72 hours of the original web session; for older B2B deals, include `user_id` (`contact.id`) so GA4 User-ID reporting still stitches attribution.

#### D. Replacing `lib/world/simulate.ts` with Real GA4 → `kpi_snapshots` Ingestion
Currently, `evaluateTask` (`lib/agents/evaluator.ts` line 24) calls `simulateKpiEffect(businessId, effect)`. To replace simulation with real data:
1. **Extend `IntakeSource` (`lib/kpis/intake.ts`):** Add `"ga4"` to `export type IntakeSource = "manual" | "csv" | "webhook" | "ga4"`.
2. **Map GA4 Metrics to `KPIS` (`lib/kpis/metrics.ts`):**
   - `organic_clicks_per_week` ← GA4 `Organic Search` `sessions` (or Search Console `clicks` when connected)
   - `organic_leads_per_week` ← GA4 `Organic Search` `keyEvents` (`generate_lead`)
   - `leads_per_week` ← Total GA4 `keyEvents` (`generate_lead`)
   - `qualified_leads_per_week`, `discovery_calls_per_week`, `revenue_booked_usd`, `win_rate` ← Computed deterministically from `deals` / `contacts` + GA4 MP-synced events.
3. **Gate `simulate.ts` Behind Explicit Demo Mode:**
   - When a `ga4_connections` row is active (or `KPI_MODE=live`), `evaluateTask` **must not** call `simulateKpiEffect`. Instead, it records `status = 'pending_measurement'` on `outcomes` and schedules a delayed evaluation step (e.g., 7 days for SEO/content tasks, 48h for social/email) that reads real `kpi_snapshots` and `campaign_metrics`.
   - `simulateKpiEffect` remains available *only* when `process.env.ALLOW_KPI_SIMULATION === "true"` and no analytics connection exists, ensuring production metrics are never polluted by synthetic noise.
4. **Upgrade `campaignMidpoint` & `campaignReadout` (`lib/campaigns/flow.ts`):**
   - Before computing `facts` in `campaignMidpoint(id)` and `campaignReadout(id)`, `workflows/campaign.ts` invokes `syncGa4Step(businessId, campaignId)` so `latestKpi` and `campaign_metrics` reflect fresh GA4 data rather than stale snapshots.
   - `campaignReadout` includes both **company-wide KPI movement** (`baseline` → `final`) and **UTM-attributed campaign metrics** (`attributed_sessions`, `attributed_engaged_sessions`, `attributed_key_events`, `attributed_conversion_rate`).

---

## 4. How to Add This to Ai-CEO (Exact Integration Points)

### 4.1 Postgres Schema (`supabase/migrations/`)

```sql
-- 1. Business timezone for send windows
ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';

-- 2. Extend content_items for calendar, dependencies, UTMs, and durable scheduling
ALTER TABLE content_items
  ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS content_role text CHECK (content_role IN ('hero', 'hub', 'help')),
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS pillar text,
  ADD COLUMN IF NOT EXISTS depends_on_id uuid REFERENCES content_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS utm_params jsonb,
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS idempotency_key text UNIQUE,
  ADD COLUMN IF NOT EXISTS attempt_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error text;

-- Update status check to include 'publishing' and 'failed'
ALTER TABLE content_items DROP CONSTRAINT IF EXISTS content_items_status_check;
ALTER TABLE content_items
  ADD CONSTRAINT content_items_status_check
  CHECK (status IN ('draft', 'blocked', 'in_review', 'approved', 'publishing', 'published', 'rejected', 'failed'));

CREATE INDEX IF NOT EXISTS idx_content_items_schedule
  ON content_items (business_id, channel, scheduled_for)
  WHERE status IN ('approved', 'publishing', 'published');

-- 3. GA4 Connections (service-role protected, like mcp_oauth)
CREATE TABLE IF NOT EXISTS ga4_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  property_id text NOT NULL,
  measurement_id text,
  auth_mode text NOT NULL CHECK (auth_mode IN ('oauth2', 'service_account')),
  credentials jsonb NOT NULL, -- encrypted tokens or service account metadata
  last_synced_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error', 'disconnected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id)
);

-- 4. Campaign-level UTM-attributed metrics from GA4 Data API v1
CREATE TABLE IF NOT EXISTS campaign_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  source_medium text NOT NULL,
  landing_page text,
  sessions int NOT NULL DEFAULT 0,
  engaged_sessions int NOT NULL DEFAULT 0,
  key_events int NOT NULL DEFAULT 0,
  window_start date NOT NULL,
  window_end date NOT NULL,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, source_medium, landing_page, window_start, window_end)
);

-- 5. Contacts GA4 client_id for Measurement Protocol stitching
ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS ga_client_id text,
  ADD COLUMN IF NOT EXISTS ga_session_id text;
```

### 4.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`)

Add three non-public planning/scheduling/analytics tools to `REGISTRY.marketing.tools` (keeping `public: true` strictly on actual publishing tools):
- `build_campaign_calendar`: `{ params: "{campaign_id}", run: marketingTools.build_campaign_calendar }` — Scaffolds tier-based `content_items` slots, assigns `segment`/`pillar`, sets `depends_on_id` from social/newsletter to Hero/Hub articles, and generates `utm_params` via `lib/marketing/utm.ts`.
- `schedule_content_post`: `{ params: "{content_id, desired_at?}", run: marketingTools.schedule_content_post }` — Validates `content_items.status === 'approved'`, computes the next timezone-aware, frequency-cap-compliant slot, sets `scheduled_for` + `idempotency_key`, and starts `scheduledPublishWorkflow`.
- `sync_ga4_metrics`: `{ params: "{campaign_id?}", run: marketingTools.sync_ga4_metrics }` — Triggers `lib/connectors/ga4.ts` to pull `runReport` data into `kpi_snapshots` and `campaign_metrics`.

### 4.3 Policy Engine & Publish Gate (`lib/policy/`)
- **`lib/policy/check.ts`:** Extend `checkPolicy` to verify `segment` and `pillar` are present when `campaign_id` is set, and validate `utm_params` against the `utm_medium` allowlist.
- **`lib/policy/rules.ts`:** Add a `limits.max_posts_per_day` rule check for `schedule_content_post` / `publish_social_post` (default `2` per channel per day).
- **`lib/policy/expert-review.ts`:** `workflows/publish.ts` must re-verify `assertSignedOff` for regulated businesses immediately before publishing (in case a sign-off was revoked or messaging house changed during `sleep`).

### 4.4 Durable Workflows (`workflows/`)
- **`workflows/publish.ts` (New):** `scheduledPublishWorkflow(contentId)` — sleeps until `scheduled_for`, checks parent `depends_on_id` and daily frequency cap (shifting & re-sleeping if needed), atomically claims `approved -> publishing`, calls the channel connector, and updates `published_url`.
- **`workflows/analytics.ts` (New):** `ga4DailySyncWorkflow(businessId)` — durable daily loop (`sleep("24h")`) calling `syncGa4ToKpis(businessId)` so `kpi_snapshots` stays current without manual CSV uploads.
- **`workflows/campaign.ts` (Update):** Call `syncGa4Step(id)` right before `midpointStep(id)` and `readoutStep(id)` so evaluations always use fresh GA4 data.

### 4.5 Connectors & API Routes (`lib/connectors/`, `app/api/`)
- **`lib/connectors/ga4.ts` (New):** Implements `runGa4Report()` (Data API v1 with token-bucket & 429 retry), `sendGa4MpEvent()` (Measurement Protocol with `/debug/mp/collect` validation helper), and `syncGa4ToKpis()` (calls `ingestKpis(points, "ga4")` from `lib/kpis/ingest.ts`).
- **`lib/marketing/utm.ts` (New):** Pure functions `buildUtmUrl(baseUrl, params)` and `validateUtmParams(params)` (colocated `utm.check.mjs` test).
- **API Routes:** `app/api/integrations/ga4/connect/route.ts` & `callback/route.ts` (OAuth2 PKCE), `app/api/analytics/sync/route.ts` (manual/cron trigger).

### 4.6 UI Pages (`app/`)
- **`/campaigns` (`app/campaigns/`):** Display Tier 1–3 deliverable checklist progress, a visual multi-channel content calendar timeline with dependency arrows, UTM tag preview, and GA4 attributed sessions/keyEvents in the campaign readout card.
- **`/connections` (`app/connections/`):** Add Google Analytics 4 card (OAuth2 sign-in or Service Account JSON upload, property selector, Measurement ID + API Secret for MP).
- **`/data` (`app/data/`):** Show `ga4` sync status, last synced timestamp, daily token-quota health indicator, and `kpi_snapshots` source badges (`ga4` vs `manual` vs `csv`).

---

## 5. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Impact | Code-Enforced Guardrail |
| :--- | :--- | :--- |
| **GA4 `(Unassigned)` / `(other)` Cardinality Explosion** | Misattributed campaigns and truncated URL reports. | Enforce `utm_medium` enum in `lib/marketing/utm.ts`; strip non-UTM query params before storing `landing_page` in `campaign_metrics`. |
| **Measurement Protocol Silent Drops (`204 No Content`)** | Server-side CRM conversions silently fail validation. | Validate all event templates against `/debug/mp/collect` in automated checks; log MP failures in `events` (`type: 'ga4_mp_error'`). |
| **72-Hour MP Attribution Window Expiry** | Late-stage B2B deals (>3 days after click) lose session attribution. | Capture `_ga` `client_id` + `user_id` at initial lead creation; send `user_id` on downstream CRM events. |
| **Stale Approval / Retracted Messaging During `sleep`** | A post approved last week publishes after a messaging house or policy change. | `workflows/publish.ts` re-runs `evaluateRules` + `assertSignedOff` + `businesses.status !== 'paused'` check upon waking from `sleep`. |
| **Duplicate Posts on Workflow Retry** | Same post published twice to LinkedIn or newsletter subscribers. | Deterministic `idempotency_key` + atomic `UPDATE ... WHERE status = 'approved' RETURNING *` claim before network call. |
| **Privacy & Consent Violations (GDPR / CCPA)** | Sending PII or unconsented tracking to GA4. | Never send email/name in MP payloads; only attach `ga_client_id` when `contacts.consent_basis` is valid; support `region1.google-analytics.com` for EU businesses. |
| **GA4 Quota Exhaustion (`429 Resource Exhausted`)** | Daily KPI sync or campaign readout fails. | Limit to 1 daily batch sync + on-demand campaign readouts; cache `runReport` results in Postgres; max 2 concurrent requests. |

---

## 6. Phased Implementation Roadmap (MVP → Production)

| Phase | Scope | Key Deliverables | Verification Criteria |
| :--- | :--- | :--- | :--- |
| **Phase 1: Calendar & UTM Foundation** | Schema + Tier templates + UTM taxonomy | Migration for `content_items` calendar/UTM columns; `lib/marketing/utm.ts`; `build_campaign_calendar` tool; `/campaigns` calendar view. | `utm.check.mjs` passes; Tier 1–3 campaign approval scaffolds exact deliverable counts with valid `segment`, `pillar`, and `utm_params`. |
| **Phase 2: Durable Scheduled Publishing** | Timezone windows, frequency caps, idempotent queue | `businesses.timezone`; `workflows/publish.ts`; `schedule_content_post` tool; atomic `approved -> publishing` claim; frequency cap in `lib/policy/rules.ts`. | Seeded post scheduled +2 min wakes via `sleep`, respects daily cap (3rd post shifts to next day), and never double-publishes on retry. |
| **Phase 3: GA4 Data API v1 Ingestion** | Replace `simulate.ts` with real GA4 `kpi_snapshots` | `ga4_connections` + `campaign_metrics` tables; `lib/connectors/ga4.ts` (`runReport`); `workflows/analytics.ts`; `IntakeSource` `"ga4"`; `workflows/campaign.ts` pre-sync. | Live/mocked GA4 `runReport` inserts `kpi_snapshots` with `source = 'ga4'`; `campaignReadout` computes exact attributed sessions & keyEvents; `simulateKpiEffect` disabled when GA4 is active. |
| **Phase 4: Measurement Protocol & Full Attribution** | Server-side CRM events & delayed task evaluation | Capture `ga_client_id` on `contacts`; `sendGa4MpEvent()` in `update_deal_stage`; `/debug/mp/collect` validation check; delayed `evaluateTask` window. | `/debug/mp/collect` returns zero `validationMessages` for `discovery_call_booked` & `closed_won`; `outcomes` score reflects real GA4 KPI deltas. |

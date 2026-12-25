# 06 — Direct Social Media Connections & Automated Blog/CMS Publishing Pipeline

**Status:** Architecture & Implementation Specification  
**Owner:** Marketing & Growth Engineering  
**Target Codebase:** Ai-CEO (`f:\Ai-CEO`)  
**Last Updated:** 2026-12-06

---

## Implementation Status (as of 2026-12-11)

This spec is mostly a plan. The Social & CMS Publisher bot (`publisher` in `lib/marketing/bots.ts`) has four public tools in `lib/tools/marketing.ts`. Each takes `{content_id}` of an approved draft, goes through `checkPolicy` (publish gate, claims check, `publish_gate` event) and `assertSignedOff` (for regulated businesses), and logs a `publish_attempt` event.

**Built**
- **`publish_article`:** sends an approved article to the one connected website (`lib/connectors/article-site.ts`): WordPress (`wordpress.ts`) or a custom site such as Next.js or Node.js (`custom-site.ts`). Not yet tested on a live site.
  - **Custom site settings:** `BLOG_SITE_URL`, `BLOG_SITE_SECRET`, `BLOG_SITE_POST_STATUS`. The site needs a small receiver: [`docs/custom-website`](../custom-website/README.md).
  - **WordPress settings:** `WORDPRESS_URL`, `WORDPRESS_USER`, `WORDPRESS_APP_PASSWORD`. The account needs the **Editor** role. Posts arrive as WordPress drafts unless `WORDPRESS_POST_STATUS=publish`.
  - **Four results:** practice run (no settings, article stays approved), draft on the website (stays approved), live (published, with its link), or failed with a reason. Only a live article is marked published.
  - **Safety:** the post is remembered in `content_items.seo.site_post`, so sending again updates the same post. It stops if the post was edited or deleted on the website, or if another post uses the same slug. Limit: 2 new posts a day; updates and practice runs don't count.
- **`check_sent_articles`:** reads articles sent earlier and marks the ones that have gone live as published.
- **Articles ready to copy** (Campaigns page): approved articles to copy or download for any other website (`lib/marketing/copy-article.ts`).
- **Finding the draft:** the Publisher's task prompt lists the newest 20 unpublished drafts (`lib/marketing/publishable.ts`).
- **`publish_social_post`:** **LinkedIn only**, text only (`lib/connectors/linkedin.ts`, env `LINKEDIN_ACCESS_TOKEN` / `LINKEDIN_AUTHOR_URN`). Limit: 2 posts per channel per UTC day. Any other channel fails with "no … connector yet".
- **`send_newsletter`:** sends through Resend (`lib/connectors/email.ts`, `RESEND_API_KEY` / `NEWSLETTER_FROM`) to consented, non-suppressed subscribers, with signed unsubscribe links (`lib/connectors/unsubscribe.ts`, `app/api/unsubscribe`) and the postal address.
- **`reply_in_community`:** always a dry run (`lib/connectors/community.ts`).
- **Connection forms:**
  - `lib/marketing/connector-schemas.ts` defines forms for facebook, instagram, threads, youtube, linkedin, x, wordpress, blogspot, custom_webhook, meta_ads, ga4, gsc, resend and custom_llm_endpoint. They are saved (secrets masked) in `department_connections` and tested by `app/api/marketing/connections/test/route.ts`.
  - YouTube, Facebook and Instagram channels can be discovered (`lib/marketing/channel-discovery.ts`).
  - **The publish tools do not read these saved connections yet; they use the env vars above.**
- **Scheduling fields:** `content_items.scheduled_for`, `idempotency_key`, `utm_params` (`20261207010000_marketing_workspace.sql`), and `post_format`, `media_urls text[]`, `video_url` (`20261210000000_agent_secrets_and_run_policy.sql`) exist. Posts are scheduled by hand in the planner, but no workflow publishes at `scheduled_for`.
- **MCP:** MCP servers (`lib/mcp/`, `/connections`) assigned to an agent add their tools to its tool list; tools from a server marked "can publish" are treated as public, and `checkPolicy` checks their text arguments (`textOfArgs`).

**Not built yet**
- **Social:** the `social_accounts` table and the social OAuth routes, the `lib/connectors/social/` `SocialConnector`, and the X and Instagram connectors. LinkedIn images and documents.
- **CMS:** the `lib/connectors/cms/` adapters (Ghost, Webflow, Shopify, DEV, MDX PR) and WordPress `featured_media`.
- **Tools:** `schedule_social_post`, `generate_og_asset`, `submit_indexnow`.
- **Data and workflows:** `external_id`, `json_ld`, `geo_score`, the `scheduled` / `publishing` statuses, `social_metrics`, `workflows/social-publish.ts`, `token-refresh.ts`, `social-metrics.ts`, and the GA4 Measurement Protocol.

---

## 1. Executive Overview & Empirical Benchmarks (2025–2026)

Ai-CEO currently includes dry-run-capable stubs for WordPress ([`lib/connectors/wordpress.ts`](../../lib/connectors/wordpress.ts)) and LinkedIn text-only posts ([`lib/connectors/linkedin.ts`](../../lib/connectors/linkedin.ts)), alongside a code-enforced Publish Gate ([`lib/policy/check.ts`](../../lib/policy/check.ts)) and an OAuth 2.0 + PKCE pattern for hosted MCP servers ([`lib/mcp/oauth.ts`](../../lib/mcp/oauth.ts)).

To move from single-shot dry-run stubs to an autonomous, founder-governed publishing engine, Ai-CEO needs two tightly coupled systems:
1. **Direct Social Media Account Connections:** OAuth 2.0 account linking, programmatic token refresh, media/carousel uploads, durable scheduling, idempotent publishing, and engagement metric polling across **LinkedIn**, **X (Twitter)**, and **Instagram/Meta**.
2. **Automated Blog Generation & CMS Publishing Pipeline:** An end-to-end pipeline from keyword/brief → grounded draft (Messaging House + Claims Library) → SEO/GEO/AEO lint & JSON-LD → visual hero/OG asset → Publish Gate & human approval → multi-CMS adapters (**WordPress**, **Ghost**, **Webflow**, **Next.js MDX**) → post-publish discovery (**IndexNow**, `sitemap.xml` `lastmod`, **GA4 Measurement Protocol**).

### 1.1 Real-World Industry Benchmarks & Platform Shifts (2025–2026)

| Domain | Empirical Benchmark / Platform Reality (2025–2026) | Architectural Implication for Ai-CEO | Source |
|---|---|---|---|
| **B2B SaaS SEO ROI** | **702% average 3-year ROI** with a **~7-month break-even**; website/blog/SEO ranks #1 among channels for ROI share (**27%**). | Prioritize high-intent BOFU ("X vs. Y", pricing, use-case) and original-data articles over generic TOFU posts. | [Position Digital](https://position.digital) / [SEO Sherpa](https://seosherpa.com) |
| **AI Overviews & Zero-Click CTR** | Google AI Overviews and answer engines reduce traditional informational organic CTR by **30–35%**, shifting value toward **AI citations (GEO/AEO)**. | Add a **GEO/AEO linter** (direct-answer capsules, named authors, verifiable claims, Schema.org v30.1+ JSON-LD) to `lib/marketing/seo.ts`. | [42DM](https://42dm.net) / [GrowthSpree](https://growthspreeofficial.com) |
| **B2B Social Engagement (LinkedIn)** | Organic B2B LinkedIn engagement averages **1.5%–3.5%**; **document carousels (PDFs)** and short-form video yield the highest interaction multipliers. | Upgrade `linkedin.ts` beyond text-only posts to support **Images API** (`/rest/images`) and **Documents API** (`/rest/documents` PDF carousels). | [Understory Agency](https://understoryagency.com) / [CarouselPost](https://carouselpost.io) |
| **X API Pay-Per-Use Migration** | X phased out legacy Free/Basic/Pro monthly tiers in favor of **Pay-Per-Use credits** (**$0.015** per plain-text `POST /2/tweets`, **$0.200** per post with URL; 3M reads/mo cap before Enterprise). | Track X API credit spend in `lib/policy/budget.ts` and enforce per-agent/daily cost caps before posting URLs. | [Outstand](https://outstand.so) / [TwexAPI](https://twexapi.io) |
| **Instagram Container Limits** | Strict **100 API-published posts** and **400 containers** per **rolling 24-hour window**; containers expire after **24 hours**. | Query `GET /{ig-user-id}/content_publishing_limit` pre-flight and run container creation + status polling inside a durable workflow. | [Meta IG Graph Docs](https://developers.facebook.com) / [Outstand](https://outstand.so) |
| **Google Sitemap Ping Deprecation** | Google **deprecated and shut down** the HTTP sitemap ping endpoint (requests return 404 or are ignored); Indexing API remains restricted to `JobPosting` and `BroadcastEvent`. | Remove any legacy sitemap ping logic; update dynamic `sitemap.xml` `<lastmod>` (`YYYY-MM-DD`) and submit URLs via **IndexNow API** for Bing/Yandex/AI crawlers. | [Google Search Central](https://developers.google.com/search) / [IndexNowFast](https://indexnowfast.com) |

---

## 2. Target Architecture & End-to-End Pipelines

### 2.1 Social Media OAuth, Scheduling & Publishing Flow

```mermaid
flowchart TD
    A["Founder clicks Connect on /connections"] --> B["OAuth 2.0 Start (PKCE / 3-Legged)"]
    B --> C["Provider Consent Screen (LinkedIn / X / Meta)"]
    C --> D["Callback: Exchange Code -> Tokens"]
    D --> E["Save Encrypted Tokens in social_accounts (RLS: service_role only)"]
    E --> F["Background Token Refresh Workflow (Cron)"]

    G["Marketing Agent: draft_social_post"] --> H["Save content_items (status: draft)"]
    H --> I["Marketing Agent: schedule_social_post / publish_social_post"]
    I --> J{"checkPolicy() Publish Gate"}
    J -- "deny (banned phrase / no draft)" --> K["content_items -> blocked + publish_gate event"]
    J -- "require_approval" --> L["content_items -> in_review + approvalTimerWorkflow"]
    L -- "Founder Approves" --> M{"scheduled_for > now()?"}
    J -- "allow" --> M
    M -- "Yes" --> N["Durable sleep(scheduled_for) in socialPublishWorkflow"]
    M -- "No" --> O["SocialConnector.publish(content_id, idempotency_key)"]
    N --> O
    O --> P["LinkedIn / X v2 / Instagram Container Flow"]
    P --> Q["Update content_items (published, published_url) + publish_attempt event"]
    Q --> R["Metrics Polling Workflow -> social_metrics & kpis"]
```

### 2.2 Automated Blog Generation & Multi-CMS Publishing Pipeline

```mermaid
flowchart LR
    A["Keyword / Campaign Brief (segment + pillar)"] --> B["Ground in Messaging House + Claims Library + Brand Guide"]
    B --> C["Generate Draft (HTML/MDX + SEO + JSON-LD)"]
    C --> D["SEO / GEO / AEO Lint (lib/marketing/seo.ts)"]
    D -- "Fails Lint (e.g. unverified claim, missing capsule)" --> C
    D -- "Passes Lint" --> E["Generate Hero / OG Image (1200x630) + Alt Text"]
    E --> F["Save content_items (status: draft)"]
    F --> G{"checkPolicy() + Expert Sign-Off (YMYL)"}
    G -- "require_approval" --> H["Founder Approval Card (Overview / Campaigns)"]
    H -- "Approved" --> I["CMS Adapter Dispatch"]
    G -- "allow" --> I
    I --> J1["WordPress REST API (Rank Math / Yoast)"]
    I --> J2["Ghost Admin API (HS256 JWT)"]
    I --> J3["Webflow Data API v2 (1 pub/min)"]
    I --> J4["Next.js MDX (GitHub PR)"]
    J1 & J2 & J3 & J4 --> K["Post-Publish: IndexNow + Sitemap lastmod + GA4 MP"]
```

---

## 3. Capability 1: Direct Social Media Account Connections

### 3.1 LinkedIn Community Management / Posts API

Ai-CEO's existing [`lib/connectors/linkedin.ts`](../../lib/connectors/linkedin.ts) sends text-only organic posts to `POST https://api.linkedin.com/rest/posts` with `LinkedIn-Version: 202611` and `X-Restli-Protocol-Version: 2.0.0`, escaping reserved "little" text characters via `escapeLittle()`.

To support production company and founder accounts:

1. **OAuth 2.0 & Scopes:**
   - **Flow:** 3-legged OAuth 2.0 Authorization Code Flow (member-context tokens; app-only tokens cannot post).
   - **Personal Profile (`urn:li:person:{id}`):** Requires `w_member_social` (self-serve via *Share on LinkedIn* product) + `openid profile` to resolve the member's `sub` URN.
   - **Organization / Company Page (`urn:li:organization:{id}`):** Requires `w_organization_social` (gated behind LinkedIn's **Community Management API** approval). The authenticating member must hold `ADMINISTRATOR`, `CONTENT_ADMIN`, or `DIRECT_SPONSORED_CONTENT_POSTER` on the target organization.
2. **Token Lifecycle & Refresh Quotas:**
   - **Access Token TTL:** **60 days** (`5,184,000` seconds).
   - **Refresh Token TTL:** **365 days** (available to approved Community Management / Marketing Developer Platform apps; self-serve *Share on LinkedIn* apps require manual re-auth every 60 days).
   - **Caching Rule:** Store `expires_at` and `refresh_token_expires_at` in `social_accounts`. Refresh proactively at `expires_at - 7 days`. Never mint a new token per request—LinkedIn enforces app-level refresh-token generation quotas.
3. **Media & Carousel Publishing:**
   - **Single / Multi-Image Posts:** Use the **Images API** (`POST /rest/images?action=initializeUpload` → `PUT` binary to `uploadUrl` → attach `urn:li:image:{id}` in `POST /rest/posts`). Supports JPG, PNG, GIF. Multi-image organic posts render as a grid.
   - **Organic Document Carousels:** LinkedIn deprecated native multi-image organic swipeable carousels. Organic carousels must be uploaded as **multi-page PDFs** via the **Documents API** (`POST /rest/documents?action=initializeUpload` → `PUT` PDF → attach `urn:li:document:{id}` with `title` in `POST /rest/posts`).
4. **Rate Limits & Error Handling:**
   - Two-tier limits (Application-level + Member-level) resetting strictly at **midnight UTC**.
   - On `HTTP 429` or `5xx`, use **exponential backoff with randomized jitter** (never tight retry loops, which risk app suspension).
   - Monitor `LinkedIn-Version` (`YYYYMM`); LinkedIn sunsets monthly API versions after ~12 months, so externalize `LINKEDIN_API_VERSION` to env/config with a startup/health warning.

### 3.2 X (Twitter) API v2

1. **OAuth 2.0 PKCE:**
   - **Flow:** Authorization Code Flow with **PKCE** (`code_challenge_method=S256`).
   - **Scopes:** `tweet.read`, `tweet.write`, `media.write`, `users.read`, and `offline.access` (required to receive a refresh token; access tokens expire in **2 hours**).
2. **2025–2026 Pay-Per-Use Pricing & Budget Impact:**
   - X retired legacy Free, Basic, and Pro monthly tiers in favor of a **Pay-Per-Use credit model** (capped at 3M post reads/month before Enterprise).
   - **Posting Costs:** `POST /2/tweets` costs **$0.015** for plain text and **$0.200** when the post includes a URL.
   - **Guardrail:** Every X publish call must log its estimated API cost into `events` / `usage` so `spendBlockedReason` (`lib/policy/budget.ts`) can enforce daily limits.
3. **Rate Limits:**
   - `POST /2/tweets`: **100 requests / 15 min** (per user) and **10,000 requests / 24h** (per app).
   - `POST /2/media/upload` (Init/Append/Finalize): **1,000–1,875 requests / 15 min** per endpoint; **50,000–180,000 requests / 24h**.
4. **v2 Chunked Media Upload Flow:**
   - Images up to **5 MB** (JPEG, PNG, WebP), GIFs up to **15 MB**, Videos up to **512 MB** (standard accounts).
   - **Sequence:**
     1. `POST /2/media/upload/initialize` (`total_bytes`, `media_type`, `media_category`) → `media_id`.
     2. `POST /2/media/upload/{media_id}/append` (chunks `<= 5 MB`, `segment_index`).
     3. `POST /2/media/upload/{media_id}/finalize`.
     4. Poll `GET /2/media/upload?media_id={id}&command=STATUS` until `processing_info.state === "succeeded"` (for video/GIF).
     5. `POST /2/tweets` with `{ text, media: { media_ids: [media_id] } }`.

### 3.3 Instagram Graph API / Meta Pages API

1. **Account Prerequisites & OAuth:**
   - Supports **Instagram Professional (Business or Creator)** accounts linked to a Facebook Page (via Facebook Login or Instagram Login for Business).
   - **Scopes (Facebook Login):** `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `instagram_manage_insights`.
2. **Token Lifecycle:**
   - Exchange the initial **24-hour** short-lived token for a **60-day long-lived token** immediately in the OAuth callback.
   - Refresh via cron when the token is `>= 24 hours` old and `< 50 days` old (`GET /oauth/access_token?grant_type=fb_exchange_token` or `ig_refresh_token`), resetting the 60-day clock.
3. **3-Step Asynchronous Container Publish Flow:**
   - Instagram requires media to be fetched from a **publicly accessible HTTPS URL** (e.g., a signed short-TTL Supabase Storage URL or public CDN). Single images must be **JPEG**.
   - **Single Image / Reel:**
     1. `POST /{ig-user-id}/media` (`image_url` or `video_url`, `media_type=REELS`, `caption`) → `creation_id`.
     2. Poll `GET /{ig-container-id}?fields=status_code` (`IN_PROGRESS` → `FINISHED`, `ERROR`, or `EXPIRED`). Containers expire after **24 hours**.
     3. `POST /{ig-user-id}/media_publish` (`creation_id`).
   - **Carousel (up to 10 items):**
     1. Create child containers (`POST /{ig-user-id}/media` with `is_carousel_item=true`, no caption).
     2. Create parent container (`POST /{ig-user-id}/media` with `media_type=CAROUSEL`, `children=[...]`, `caption`).
     3. Poll parent container until `FINISHED`, then call `POST /{ig-user-id}/media_publish`.
4. **Rate Limits:**
   - **100 API-published posts** per **rolling 24-hour window** (carousels count as 1 post).
   - **400 containers** per **rolling 24-hour window**.
   - Pre-flight check: `GET /{ig-user-id}/content_publishing_limit?fields=quota_usage,config`.
   - General Graph API throughput: `4,800 * impressions` per 24h and ~200 calls/hour per user token.

### 3.4 Unified `SocialConnector` Abstraction vs. MCP Server Approach

| Dimension | First-Class `SocialConnector` (`lib/connectors/social/`) | External MCP Server (`lib/mcp/`) |
|---|---|---|
| **OAuth & Token Refresh** | Native `/connections` UI + `social_accounts` table + deterministic cron refresh before 60d/2h expiry. | Relies on external MCP server supporting MCP OAuth (`mcp_oauth`) and handling provider-specific refresh. |
| **Multi-Step Media & Containers** | Full control over X chunked upload, LinkedIn PDF carousels, and IG container polling inside durable Vercel Workflow steps. | Fragile over single-call MCP tool invocations; hard to checkpoint 24h container TTLs or 5MB chunk retries. |
| **Publish Gate & Idempotency** | Native `content_id` + `idempotency_key` enforcement; zero-trust `checkPolicy()` before network call. | `checkPolicy` only inspects `textOfArgs(params)` (`lib/policy/check.ts` L39); lacks structured media/URL cost metadata. |
| **Metric Polling & KPIs** | Direct polling into `social_metrics` and `kpis` for campaign readouts (`lib/campaigns/flow.ts`). | Not standardized across third-party MCP servers. |

**Decision:** Use a **hybrid architecture**:
- Build a **first-class `SocialConnector` interface** in `lib/connectors/social/` for **LinkedIn, X, and Instagram** (core B2B/B2C channels requiring stateful media uploads, strict rate-limit/cost guards, and metric polling).
- Retain **MCP (`lib/mcp/`)** for long-tail channels (e.g., Mastodon, Threads, Bluesky, or agency Buffer/Hootsuite servers) where founders bring their own hosted MCP endpoint.

#### Idempotency & Metric Polling
- **Idempotency Key:** Computed deterministically as `sha256("${businessId}:${contentId}:${channel}:${accountId}")` and stored on `content_items.idempotency_key` (and in `events` for `publish_attempt`). Before calling any provider `POST`, the connector checks `content_items.status === 'published'` and `external_id IS NOT NULL` to guarantee at-most-once publishing across Vercel Workflow retries.
- **Metric Polling:** A scheduled workflow (`workflows/social-metrics.ts`) polls impressions, clicks, likes, comments, and shares at `T+1h`, `T+24h`, `T+7d` post-publish, writing snapshots to `social_metrics` and rolling them up into `kpis` for campaign mid-point and end-date readouts.

---

## 4. Capability 2: Automated Blog Generation & CMS Publishing Pipeline

### 4.1 End-to-End Pipeline Stages

1. **Stage 1 — Keyword & Brief Intake:**
   - Triggered by CEO plan (`draft_seo_article` / `plan_seo_refresh`) or a Campaign (`campaign_id`).
   - Enforces the Marketing Dept rule ([`docs/departments/marketing.md`](../departments/marketing.md) §4): every brief **must** name a `segment` and a `pillar` from the `messaging` knowledge document.
2. **Stage 2 — Grounded Draft (Messaging House + Claims Library):**
   - Loads `brand` and `messaging` documents + `searchKnowledge(businessId, keyword)` hits.
   - Injects the **Claims Library** ("May say" with evidence URLs/KPIs, "Never say" banned phrases). Any factual claim without a matching source in the Claims Library is stripped or flagged before saving.
3. **Stage 3 — SEO / GEO / AEO Lint & JSON-LD (`lib/marketing/seo.ts`):**
   - **Traditional SEO:** `seo_title <= 60` chars (`SEO_TITLE_MAX`), `meta_description <= 155` chars (`META_MAX`), sanitized HTML (`cleanHtml`), `>= 2` `internalLinks`, mandatory bottom CTA (`withCallToAction`).
   - **GEO / AEO Lint (new):**
     - **Direct Answer Capsule:** Require a concise 40–60 word summary paragraph immediately after the first `<h2>` or intro so AI answer engines (ChatGPT, Perplexity, Google AI Overviews) can extract a clean citation.
     - **Authorship & Trust (Google People-First):** Require a named author from `team_members` (`reviewed_by` / `author_id`) and an optional AI-assisted disclosure note for YMYL/regulated businesses.
     - **Question-Driven H2/H3s & Data Tables:** Validate presence of structured comparison tables (`<table>`) or listicles where intent is comparative/BOFU.
   - **JSON-LD Generation:** Emit Schema.org v30.1+ `Article` (or `TechArticle`), `Organization`, `Person` (author), and `SpeakableSpecification` JSON-LD stored in `content_items.json_ld`. *(Note: Google sunsetted FAQ/HowTo SERP rich snippets, so do not rely on them for SERP real estate, but retain clean `Article`/`Product`/`Organization` JSON-LD for AI entity parsing.)*
4. **Stage 4 — Visual Hero & OG Asset Generation:**
   - Generate a branded `1200x630` PNG/JPEG Open Graph + Hero image (via deterministic HTML/SVG-to-PNG template using `DESIGN.md` / business brand tokens, or an approved image generator), generate descriptive `alt` text, and store in Supabase Storage (`content-assets/{businessId}/{contentId}/og.png`).
5. **Stage 5 — Publish Gate & Human Approval:**
   - `saveDraft` writes to `content_items` (`status: 'draft'`, `seo`, `json_ld`, `media_urls`).
   - `publish_article` (`public: true`) triggers `checkPolicy()` (`lib/policy/check.ts`) and `assertSignedOff()` (`lib/policy/expert-review.ts` if regulated).
   - Moves `content_items.status` to `in_review` and pauses via `approvalTimerWorkflow` until founder/reviewer approval.
6. **Stage 6 — Multi-CMS Adapters (`lib/connectors/cms/`):**

| CMS Adapter | Auth Mechanism | SEO & Meta Handling | Rate Limits & Constraints |
|---|---|---|---|
| **WordPress** (upgrade `wordpress.ts`) | Application Password (`Basic`) or OAuth/JWT | Upload hero to `POST /wp-json/wp/v2/media` → `featured_media`. Send `rank_math_title`, `rank_math_description`, `rank_math_focus_keyword` (Rank Math) or `_yoast_wpseo_title`, `_yoast_wpseo_metadesc` (Yoast). **Requires** `register_meta(..., ['show_in_rest' => true])` on WP site; otherwise meta is silently dropped. | No core limit; host/WAF (Cloudflare, Wordfence) typically caps at **60–100 RPM**. |
| **Ghost Admin API** | Short-lived **HS256 JWT** (max **5-min** expiry) signed with `id:secret` Admin API key | `POST /ghost/api/admin/posts/?source=html` with `feature_image`, `meta_title`, `meta_description`, `codeinjection_head` (for JSON-LD). | No fixed numeric limit; Ghost(Pro) fair-use advises **< 50 req/sec**; strict brute-force limits on auth endpoints. |
| **Webflow Data API v2** | OAuth 2.0 Bearer Token or Site API Token | `POST /v2/collections/{collection_id}/items` (maps `slug`, `seo-title`, `meta-description`, `og-image`, `json-ld` fields), followed by `POST /v2/sites/{site_id}/publish`. | **60 RPM** (Starter/Basic), **120 RPM** (CMS/Business). **Site publish strictly capped at 1 req/min per site.** Respect `X-RateLimit-Remaining` & `Retry-After`. |
| **Next.js MDX (GitHub PR)** | GitHub App Installation Token / OAuth | Writes `content/blog/{slug}.mdx` with YAML frontmatter (`title`, `seoTitle`, `description`, `ogImage`, `jsonLd`) and opens a PR via GitHub REST API. | GitHub REST API **5,000 req/hr** per installation. Ideal for developer-led SaaS sites. |

7. **Stage 7 — Post-Publish Discovery & Attribution:**
   - **Sitemap `lastmod` (No Ping):** Never call Google's deprecated `/ping?sitemap=` endpoint. For Next.js/Webflow/WordPress/Ghost, ensure the CMS updates `<lastmod>` in `sitemap.xml` using W3C `YYYY-MM-DD` format.
   - **IndexNow API:** Immediately `POST https://api.indexnow.org/indexnow` with `{ host, key, keyLocation, urlList: [published_url] }` to notify Bing, Yandex, and AI-crawler ecosystems within minutes.
   - **Google Search Console:** Use Search Console URL Inspection API to verify indexability; reserve Google Indexing API (`200 req/day`) strictly for `JobPosting` / `BroadcastEvent` pages.
   - **GA4 Measurement Protocol:** Fire a server-side `cms_article_published` event to `https://www.google-analytics.com/mp/collect` (or `region1.google-analytics.com/mp/collect` for EU) with `measurement_id`, `api_secret`, `content_id`, `campaign_id`, and `pillar` to augment client-side `gtag.js` attribution.

---

## 5. Exact Ai-CEO Integration Design

### 5.1 Postgres Schema Additions (`supabase/migrations/`)

1. **`social_accounts` (Service-Role Only, mirroring `mcp_oauth`):**
   - `id uuid primary key`, `business_id uuid references businesses(id) on delete cascade`, `provider text check (provider in ('linkedin', 'x', 'instagram'))`, `account_urn text not null` (e.g. `urn:li:organization:123`, X `user_id`, IG `ig_user_id`), `account_type text check (account_type in ('personal', 'organization', 'business', 'creator'))`, `display_name text`, `scopes text[]`, `tokens jsonb` (access + refresh tokens), `access_expires_at timestamptz`, `refresh_expires_at timestamptz`, `status text check (status in ('connected', 'expiring', 'expired', 'revoked'))`, `updated_at timestamptz`.
   - `alter table social_accounts enable row level security; revoke all on social_accounts from anon, authenticated;`
2. **`content_items` Extensions:** *(`scheduled_for`, `idempotency_key` (not unique) and `media_urls` (as `text[]`) already exist.)*
   - Add `scheduled_for timestamptz`, `idempotency_key text unique`, `external_id text`, `cms_target text`, `media_urls jsonb`, `json_ld jsonb`, `geo_score numeric`.
   - Extend `status` check constraint to include `'scheduled'` and `'publishing'`.
3. **`social_metrics` Table:**
   - `id uuid primary key`, `business_id uuid`, `content_id uuid references content_items(id)`, `provider text`, `captured_at timestamptz`, `impressions int`, `clicks int`, `likes int`, `comments int`, `shares int`, `raw jsonb`.

### 5.2 Department Registry (`lib/agents/registry.ts`)

Add/update tools under `REGISTRY.marketing.tools`:
- `schedule_social_post`: `{ content_id, scheduled_for, account_id }` (`public: true` — enters Publish Gate before scheduling).
- `generate_og_asset`: `{ content_id, template? }` (non-public; attaches `media_urls` to `content_items`).
- `submit_indexnow`: `{ content_id }` (non-public; fires IndexNow after `published_url` is set).
- Update `publish_social_post` and `publish_article` to accept optional `account_id` / `cms_target` while keeping `content_id` mandatory for `checkPolicy()`.

### 5.3 Policy Engine, Publish Gate & Budget (`lib/policy/`)

- **`lib/policy/check.ts`:** Update `checkPolicy()` to validate `media_urls` alt-text presence and `Claims Library` substantiation for `public` tools, and allow `'scheduled'` transition after `'approved'`.
- **`lib/policy/budget.ts`:** Record X API Pay-Per-Use costs (`$0.015` / `$0.200`) against the daily/agent budget cap alongside Claude CLI model spend.
- **`lib/policy/scopes.ts`:** `PUBLIC_TOOLS` automatically picks up `schedule_social_post` via `public: true`.

### 5.4 Durable Workflows (`workflows/`)

- **`workflows/social-publish.ts`:** `socialPublishWorkflow(contentId, accountId)` — executes `sleep(scheduledFor)` (zero-cost durable wait), checks `content_items.status === 'approved'` and idempotency key, refreshes token if within buffer, publishes via `SocialConnector`, and triggers `socialMetricsWorkflow`.
- **`workflows/token-refresh.ts`:** Daily cron workflow scanning `social_accounts` where `access_expires_at < now() + interval '7 days'` (or `< now() + interval '1 hour'` for X 2h tokens), refreshing tokens and logging `token_refreshed` / `token_expiring` events.

### 5.5 UI & API Routes (`app/`)

- **`/connections` (`app/connections/page.tsx`):** Add a **Social Accounts** section alongside MCP Servers with Connect/Reconnect OAuth buttons for LinkedIn (Personal vs. Org URN picker), X (PKCE), and Instagram (Page/IG Business picker), showing token expiry countdowns.
- **`app/api/oauth/social/[provider]/start` & `/callback`:** Mirrors `app/api/mcp/` OAuth callback handling using `getServiceSupabase()`.
- **Overview & `/campaigns`:** Render `scheduled_for` badges, OG image previews, and GEO/SEO lint scores inside the founder approval card.

---

## 6. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Root Cause | Guardrail / Mitigation |
|---|---|---|
| **Silent Token Expiry** | LinkedIn (60d/365d), Meta (60d), or X (2h) tokens expire without refresh. | Proactive `token-refresh.ts` cron + `expiring` status alert on `/connections` + founder notification event. |
| **Duplicate Social Posts** | Vercel Workflow step retry after a network timeout on `POST`. | Deterministic `idempotency_key` (`sha256(businessId:contentId:channel:accountId)`) checked before every API call. |
| **X API Credit Exhaustion** | Frequent URL posts (`$0.200` each) drain prepaid X developer credits. | Meter X API calls in `lib/policy/budget.ts`; fail closed if daily/monthly social API budget is exceeded. |
| **Instagram Container Expiry / Cap** | Publishing delayed >24h after container creation, or >100 posts/24h. | Create IG containers *inside* `socialPublishWorkflow` immediately after `sleep(scheduledFor)` wakes, and pre-check `content_publishing_limit`. |
| **WordPress Meta Silently Dropped** | `rank_math_*` or `_yoast_wpseo_*` not registered with `show_in_rest: true`. | Run a `GET /wp-json/wp/v2/posts/{id}?context=edit` verification check post-create; warn on `/connections` if meta keys are absent. |
| **Webflow 1/min Site Publish Limit** | Multiple articles approved and published within 60 seconds. | Queue Webflow `sites/{id}/publish` calls behind a per-site 65s debounce/mutex in workflow. |
| **Unsubstantiated / YMYL Claims** | LLM invents customer metrics or medical/financial promises. | Claims Library check in `seo.ts` + `checkPolicy()` + mandatory `assertSignedOff()` (`lib/policy/expert-review.ts`) for regulated businesses. |

---

## 7. Phased Implementation Roadmap

1. **Phase 1 — MVP (Social OAuth + WordPress Media/Meta Upgrade):**
   - Add `social_accounts` migration (RLS service-role only) and `/api/oauth/social/[provider]/*` routes for LinkedIn & X.
   - Upgrade `lib/connectors/linkedin.ts` (org vs. personal URN, Images API) and `lib/connectors/wordpress.ts` (`featured_media` upload + Rank Math/Yoast verification).
   - Add `idempotency_key` to `content_items` and `socialPublishWorkflow` durable scheduling.
2. **Phase 2 — V1 (Instagram Containers, LinkedIn Carousels, GEO Lint & OG Assets):**
   - Implement Instagram 3-step container + carousel flow and pre-flight `content_publishing_limit` check.
   - Add LinkedIn Documents API (PDF carousel upload) and X v2 chunked media upload (`initialize`/`append`/`finalize`).
   - Extend `lib/marketing/seo.ts` with GEO/AEO lint (direct-answer capsule, named author, Schema.org v30.1+ JSON-LD) and automated `1200x630` OG image generation.
3. **Phase 3 — Production (Multi-CMS, Post-Publish Indexing & Closed-Loop Metrics):**
   - Add Ghost Admin API (HS256 JWT), Webflow Data API v2 (with 1/min publish debounce), and Next.js MDX GitHub PR adapters.
   - Wire `IndexNow` submission, `sitemap.xml` `lastmod` verification, and GA4 Measurement Protocol events.
   - Launch `workflows/social-metrics.ts` polling (`T+1h`, `T+24h`, `T+7d`) into `social_metrics` and `kpis` for automated campaign readouts.

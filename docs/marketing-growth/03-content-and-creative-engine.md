# Automated Content & Creative Engine Specification

**Status:** Architecture & Implementation Spec  
**Target Codebase:** Ai-CEO (`f:\Ai-CEO`)  
**Department:** Marketing (`lib/agents/registry.ts` -> `REGISTRY.marketing`, `docs/departments/marketing.md`)  
**Last Updated:** December 2026  

---

## Implementation Status (as of 2026-12-11)

This spec is partly built. The Content & Creative Bot (`creative` in `lib/marketing/bots.ts`) has six tools.

**Built**
- **Draft tools (`lib/tools/creative.ts`, skill `lib/marketing/skills/creative.md`):** `draft_social_post`, `draft_carousel`, `repurpose_content`, `draft_newsletter`, `draft_press_release`, `draft_community_reply`.
  - Each is written by the model from the company profile, brand and messaging documents and active claims, and saved as a `content_items` draft.
  - `lib/marketing/creative.ts` checks every draft for numbers not in those facts, expired claims, placeholders and platform length, plus banned phrases. The writer gets one chance to fix it; what still fails is saved with `gate.passed = false` and shown as "needs edit".
- **Slide images:** `GET /api/marketing/creative/[id]/card?slide=n` draws a 1080x1350 PNG from the draft's own text with `next/og`.
- **Claims gate:** `lib/marketing/claims.ts` (`extractQuantitativeAssertions`, `validateClaims`; tests in `claims.check.mjs`) is called from `checkPolicy`. When the business has `claims_library` rows, a public tool is denied if the draft has ungrounded or expired numeric claims. Claims are matched against `claims_library` rows, not against `claim_ids` on the draft.
- **Sign-off:** expert sign-off for regulated businesses (`assertSignedOff`, `content_items.reviewed_by`) is enforced before any publish.
- **Media on posts:** `content_items` has `post_format` (`text`, `image`, `video`, `reel`, `carousel`, `pdf_carousel`, `article`, `short`), `media_urls[]` and `video_url` (`20261210000000_agent_secrets_and_run_policy.sql`). These are set by hand through the planner (`app/api/marketing/schedule/route.ts`, `components/marketing/planner-scheduler.tsx`) and listed as "Media" by `app/api/assets/route.ts`. No tool generates or uploads media.
- **Research files:** the Intelligence Bot writes md/html/doc/json files (`lib/intelligence/deliverables.ts`), which are listed as Documents.

**Not built yet**
- **Tools:** `draft_lifecycle_email`, `generate_visual_asset`, `render_carousel_pdf`.
- **Data and libraries:** the `media_assets` table, the `content_items.media_asset_ids` / `claim_ids` / `pillar` / `segment` / `ai_generated` columns, and `profile.brand_tokens`. Satori, resvg, pdf-lib, Sharp and `lib/creative/providers/` are not dependencies.
- **Provenance and gate checks:** C2PA signing and the media / aspect-ratio checks in the gate.
- **Connectors:** LinkedIn image/document upload, the Instagram and X connectors (`lib/connectors/instagram.ts` / `x.ts` do not exist), and WordPress `featured_media`.

---

## 1. Executive Overview & Real-World Benchmarks

Ai-CEO's current Marketing department (`lib/tools/marketing.ts`) supports LLM-generated SEO articles (`draft_seo_article`, `plan_seo_refresh`) and template-stubbed text drafts (`draft_social_post`, `draft_newsletter`, `draft_press_release`, `draft_community_reply`), all routed through `content_items` and `lib/policy/check.ts` before publishing. However, modern B2B and SaaS distribution is **multimodal and claim-sensitive**: text-only social posts underperform visual carousels by 1.45x–2.14x, ungrounded LLM copy risks FTC enforcement, and generative AI media without provenance violates EU AI Act Article 50.

This specification defines:
1. **Automated Content Creation**: Grounded, zero-hallucination generation of long-form SEO articles, lifecycle newsletters, and platform-native social/community copy anchored to a structured **Messaging House & Claims Library**.
2. **The Creative Engine**: A hybrid **Programmatic + Generative** visual asset pipeline that produces brand-locked carousels, quote cards, stat graphics, OG images, and AI-generated editorial/product visuals—with C2PA provenance, Supabase Storage persistence, and mandatory **human visual preview in the Publish Gate**.

### Empirical Benchmarks (2025–2026)

| Domain | Metric | Benchmark / Finding | Architectural Implication for Ai-CEO |
|---|---|---|---|
| **LinkedIn Engagement** | Carousel (Native PDF) vs. Single Image | Carousels achieve **5.8%–7.0%** follower engagement and a **1.45x–2.0x reach multiplier** over single images (**1.8%–5.3%** ER), driven by dwell time and saves ([CarouselPost](https://carouselpost.io), [GetCreator](https://getcreator.io)). | Prioritize multi-slide PDF carousels via LinkedIn Documents API over static single-image posts. |
| **Instagram Engagement** | Feed Carousel vs. Single Image | Carousels deliver **1.55x–2.14x higher engagement** (**0.55%–1.92%** ER) than static photos (**0.35%–1.74%** ER) and trigger significantly more saves ([Socialinsider](https://www.socialinsider.io), [CarouselPost](https://carouselpost.io)). | Render 4:5 (1080×1350) multi-slide JPEG carousels as the default Instagram feed format. |
| **B2B SaaS SEO Conversion** | Blog vs. Landing Page vs. Content Upgrade | Median whole-site/blog visitor-to-lead CVR is **1.1%–1.8%**; dedicated landing pages hit **3.8%–5.0%** (top decile **8%–15%**); inline blog content upgrades convert at **5.2%–12%** ([Floe](https://floe.so), [OctoAgency](https://octoagency.io)). | `draft_seo_article` must pair search copy with contextual inline CTAs to `product_url` or lead-magnet upgrades. |
| **B2B Email CTR** | Broadcast vs. Behavioral Nurture | Broadcast newsletters average **2.0%–3.5%** CTR (**5.5%–9.0%** CTOR); behavioral/segmented lifecycle sequences hit **3.0%–7.0%** CTR ([EmailAwesome](https://emailawesome.com), [GrowthSpree](https://growthspreeofficial.com)). | Add `draft_lifecycle_email` for segmented journeys alongside `draft_newsletter`, with a 10% holdout control group. |
| **Programmatic Rendering** | Satori (`resvg-js`) vs. Headless Chromium (Playwright/Puppeteer) | Satori renders in **20–150 ms** using **~30–50 MB RAM** (serverless-safe); warm Playwright takes **200–600 ms** (**1.5–5s+** cold) and **250–400 MB+ RAM** ([Imejis](https://imejis.io), [RenderScreenshot](https://renderscreenshot.com)). | Default to **Satori + `@resvg/resvg-js` + Sharp** for quote cards, stat graphics, OG images, and carousel slides; reserve Playwright for complex CSS Grid/chart renders. |
| **Generative Image APIs** | Latency, Cost & Text Accuracy | **Flux (Schnell/Pro)**: ~1.3–4s, **$0.003–$0.025/img**, best speed/photorealism; **Imagen 3/Flash**: ~4–6s, **$0.02–$0.035/img**; **GPT Image**: ~4–7s, **$0.01–$0.14+/img**, best instruction/inpainting; **Ideogram**: ~7–10s, **$0.04–$0.08/img**, **#1 text rendering** ([Simplismart](https://simplismart.ai), [MoodNode](https://moodnode.ai)). | Route photorealistic/editorial backgrounds to **Flux**, text-in-image posters to **Ideogram**, and image edits to **GPT Image**, then composite brand overlays deterministically. |
| **AI & Ad Compliance** | FTC Section 5 & EU AI Act Art. 50 | EU AI Act Art. 50 transparency & machine-readable marking (**C2PA**) enforceable **Aug 2, 2026** (legacy grace **Dec 2, 2026**); FTC enforces Section 5 deception, Endorsement Guides, and Consumer Review Rule against synthetic testimonials ([AI Act Info](https://aiact-info.eu), [FTC](https://www.ftc.gov)). | Embed **C2PA** provenance on all AI-generated assets, enforce `profile.ai_disclosure`, and block unverified claims or synthetic testimonials in the Publish Gate. |

---

## 2. Target Architecture & End-to-End Pipeline

The Content & Creative Engine extends Ai-CEO's existing **Draft → Policy/Publish Gate → Founder/Expert Approval → Publish** invariant (`AGENTS.md`, `docs/departments/marketing.md` §7). No tool ever writes and publishes in a single step, and no visual asset reaches an external API without being stored, provenance-tagged, and previewed in the Publish Gate.

```mermaid
flowchart TD
    subgraph Strategy["1. Strategy & Grounding Layer"]
        MH["Messaging House & Claims Library<br/>(documents: kind = 'messaging', 'brand')"]
        BP["Business Profile & Brand Tokens<br/>(businesses.profile: colors, fonts, regulated, ai_disclosure)"]
    end

    subgraph Agents["2. Marketing Agent (Durable Workflow: workflows/task-run.ts)"]
        TXT["Text Drafting Tools<br/>draft_seo_article, draft_lifecycle_email,<br/>draft_social_post, draft_community_reply"]
        CG["Claim Grounding Validator<br/>(Extracts numbers/claims -> maps to claim_ids)"]
        CR["Creative Engine Tools<br/>generate_visual_asset, render_carousel_pdf"]
    end

    subgraph Renderers["3. Dual-Engine Creative Pipeline"]
        PROG["Programmatic Renderer<br/>Satori + resvg-js / Playwright + pdf-lib<br/>(Carousels, Stat Cards, Quotes, OG)"]
        GEN["Generative AI Router<br/>Flux / Ideogram / GPT Image / Imagen 3<br/>(Hero Visuals, Editorial Backgrounds)"]
        POST["Sharp Post-Processor & C2PA Signer<br/>(1:1, 4:5, 9:16, 16:9 crops + Brand Frame + C2PA)"]
    end

    subgraph Storage["4. Persistence"]
        SB_ST[("Supabase Storage<br/>bucket: media-assets")]
        DB_MA[("Postgres: media_assets")]
        DB_CI[("Postgres: content_items<br/>(status: draft)")]
    end

    subgraph Gate["5. Policy Engine & Publish Gate (lib/policy/check.ts)"]
        RULES["evaluateRules()<br/>banned_phrases, daily limits, budget_usd"]
        MEDIA_CHK["Visual & Claim Gate<br/>Unverified claim check, C2PA/disclosure,<br/>channel aspect-ratio & file-size check"]
        UI_PREV["Overview Approval Card<br/>Full Text + Visual Thumbnail / Carousel Pager"]
        EXP["Expert Reviewer Sign-Off<br/>(if profile.regulated = true)"]
    end

    subgraph Publish["6. Connectors (lib/connectors/*)"]
        LI["LinkedIn Posts / Images / Documents API"]
        IG["Instagram Graph API (Carousels/Reels)"]
        XAPI["X API v2 (Chunked Media Upload)"]
        WP["WordPress REST API + OG Image"]
        RES["Resend / Postmark (Inline Images + Unsub)"]
    end

    MH --> TXT
    MH --> CG
    BP --> CR
    TXT --> CG --> DB_CI
    CR -->|Template-based| PROG --> POST
    CR -->|AI-generated| GEN --> POST
    POST --> SB_ST
    POST --> DB_MA
    DB_MA -->|media_asset_ids| DB_CI

    DB_CI --> RULES
    DB_MA --> MEDIA_CHK
    RULES --> MEDIA_CHK --> UI_PREV --> EXP
    EXP -->|status = 'approved'| LI & IG & XAPI & WP & RES
```

---

## 3. Detailed Design: Automated Content Creation

### 3.1 Grounding in the Messaging House & Claims Library (Zero-Hallucination Architecture)

Currently, `draft_seo_article` (`lib/tools/marketing.ts` lines 166–174) instructs the model via system prompt not to invent statistics, while `draft_social_post`, `draft_newsletter`, `draft_press_release`, and `draft_community_reply` use static string templates. To upgrade all content tools to LLM-assisted generation without hallucinated claims:

> **As built:** claims live in the `claims_library` table (`claim_text, metric_value, source_ref, status, expires_at`). The Intelligence Bot's `propose_messaging_house` writes them, and they can be edited via `app/api/marketing/claims/route.ts`. `validateClaims` runs only inside `checkPolicy` for public tools, not after drafting.

1. **Structured Claims Library inside `documents` (`kind = 'messaging'`)**:
   - Store a machine-readable JSON/YAML frontmatter or structured section inside the founder-approved `messaging` document:
     - `claims`: Array of `{ id: string, statement: string, metric_value?: string, source_type: "kpi" | "document" | "url" | "case_study", source_ref: string, expires_at?: string, regulated_flag?: boolean }`.
     - `never_say`: Array of prohibited phrases/claims (automatically synced to `policies.limits.banned_phrases`).
     - `pillars` & `segments`: Named ICPs and 3 messaging pillars.
2. **Prompt Injection & Citation Requirement**:
   - Every content drafting tool loads the active `messaging` and `brand` documents plus `businesses.profile`.
   - The LLM must return structured JSON (via Zod in `lib/agents/schemas.ts`) containing `body`, `pillar`, `segment`, and `claim_ids_used: string[]`.
3. **Deterministic Claim Grounding Validator (`lib/marketing/claims.ts`)**:
   - Runs in TypeScript immediately after `generateJson` / `generateText` and **again** inside `checkPolicy`:
   - Scans `title` + `body` for quantitative assertions (regex for percentages `\d+(\.\d+)?%`, currency `\$\d+`, multipliers `\d+x`, timeframes `\d+\s+(days|weeks|months|years)`).
   - Verifies that every quantitative assertion either matches a `metric_value` in the cited `claim_ids_used` (and that `expires_at` has not passed) or matches a deterministic value in `businesses.profile` / latest `kpi_snapshots`.
   - Unmatched numeric claims or expired proof points cause the draft to be flagged (`status: 'blocked'`) before reaching the founder's approval queue.

### 3.2 Long-Form SEO Blog Posts (`draft_seo_article`)

Extends the existing `draft_seo_article` in `lib/tools/marketing.ts`:
- **Inputs**: `{ keyword, product_url?, product_name?, angle?, pillar, segment, author_id?, include_og_image?: boolean }`.
- **People-First / E-E-A-T Compliance**:
  - Attaches `author_id` (from `team_members`) so every published WordPress post renders a named author byline.
  - Injects a structured JSON-LD `Article` + `FAQPage` schema block and an inline **Content Upgrade CTA** (targeting the 5.2%–12% blog-to-lead benchmark) linking to `product_url` (validated via `sameSite(product_url, website)`).
  - Optionally triggers `generate_visual_asset` (`template: "og_image"`, `aspect_ratio: "16:9"` / `1200x630`) so WordPress posts ship with a custom branded featured/OG image.

### 3.3 Lifecycle Newsletters & Behavioral Nurture (`draft_newsletter`, `draft_lifecycle_email`)

- **`draft_newsletter`** (Broadcast): Upgrades from static template to Messaging House-grounded LLM generation. Enforces `10%` holdout control group tagging (`email_subscribers` cohort split) to measure emailed-cohort conversion vs. control (`docs/departments/marketing.md` §8).
- **`draft_lifecycle_email`** (New Tool): `{ journey, step, segment, pillar, trigger_event, goal, media_asset_id? }`. Generates single-step onboarding, activation, or win-back emails.
- **Compliance & Delivery**:
  - `send_newsletter` (`lib/tools/marketing.ts` lines 357–416) already enforces `postal_address`, `UNSUBSCRIBE_SECRET`, signed one-click unsubscribe URLs, and `email_suppressions`.
  - Extend HTML rendering to embed approved `media_assets` (header banner or stat card) via public CDN URLs with `alt` text and `width="600"` responsive attributes.

### 3.4 Multi-Platform Social & Community Copy (`draft_social_post`, `draft_community_reply`)

Upgrades `draft_social_post` from static template to platform-aware generation:

| Platform (`channel`) | Copy Constraints | Visual Pairing Default | Connector Target |
|---|---|---|---|
| `linkedin` | ≤ 3,000 chars; hook in first 210 chars ("see more" fold); escaped via `escapeLittle()` (`lib/connectors/linkedin.ts`) | Native PDF Carousel (`4:5` or `1:1`) or Stat Card | LinkedIn Posts + Documents/Images API |
| `x` | ≤ 280 chars per post (or 3–6 post thread array); no >2 hashtags | `16:9` or `1:1` Stat/Quote Card (up to 4 images) | X API v2 `POST /2/tweets` + Media Upload |
| `instagram` | ≤ 2,200 chars; front-loaded hook; 3–5 niche hashtags | `4:5` (1080×1350) Carousel (up to 10 JPEGs) | Instagram Graph API Container Publish |
| `reddit` / `community` | Value-first, non-promotional, transparent affiliation; zero hard CTAs | Optional diagram/screenshot only if directly helpful | Discord / Slack / Reddit API (`draft_community_reply`) |

---

## 4. Detailed Design: Creative Engine (Visual Asset Generation)

The Creative Engine separates **deterministic layout & typography** (Programmatic) from **open-ended photography & illustration** (Generative AI), preventing diffusion models from hallucinating logos, brand hex codes, or misspelled statistics.

### 4.1 Dual-Engine Routing Matrix

| Asset Type | Engine | Stack / Provider | Target Latency | Cost / Asset |
|---|---|---|---|---|
| **LinkedIn PDF Carousel** (5–10 slides) | Programmatic | Satori + `@resvg/resvg-js` + `pdf-lib` | 150–400 ms total | ~$0.00 |
| **Instagram Carousel** (4:5 JPEGs) | Programmatic (+ optional AI bg) | Satori + `@resvg/resvg-js` + Sharp | 100–300 ms/slide | $0.00–$0.02 |
| **Quote Cards & Stat Graphics** | Programmatic | Satori + `@resvg/resvg-js` | 50–150 ms | ~$0.00 |
| **Blog OG / Featured Images** (1200×630) | Programmatic | Satori (or Playwright for complex charts) | 50–300 ms | ~$0.00 |
| **Complex Data Charts / UI Mockups** | Programmatic | Headless Playwright (pooled Chromium) | 200–600 ms (warm) | Compute only |
| **Editorial / Photorealistic Hero** | Generative AI | **Flux** (BFL / Fal.ai) | 1.3–4.0 s | $0.003–$0.025 |
| **Text-in-Image Poster / Ad Creative** | Generative AI | **Ideogram** (3.0+) | 7.0–10.0 s | $0.04–$0.08 |
| **Product Mockup Edit / Inpainting** | Generative AI | **GPT Image** (OpenAI) | 4.0–7.0 s | $0.01–$0.14+ |
| **Safety-Sensitive Brand Photography** | Generative AI | **Google Imagen 3 / 4** (Vertex AI) | 4.0–6.0 s | $0.02–$0.035 |

### 4.2 Programmatic Template-Based Rendering

1. **Brand Token Lock**:
   - Reads `brand_tokens` from `businesses.profile` (or falls back to defaults in `DESIGN.md`): `primary_color`, `secondary_color`, `surface_color`, `text_color`, `font_heading`, `font_body`, `logo_svg_url`, `safe_margin_px`.
   - Fonts (`.woff2` / `.ttf`) are bundled or cached in memory so Satori renders deterministically without network flakiness.
2. **Template Registry (`lib/creative/templates/`)**:
   - `carousel_slide_cover`: Eyebrow tag, bold headline (≤ 10 words), subtitle, brand logo, swipe indicator.
   - `carousel_slide_body`: Slide number (`02 / 07`), H2 heading, 1–3 bullet points or single stat callout, source citation footer.
   - `carousel_slide_cta`: Summary takeaway, CTA button graphic, brand URL.
   - `stat_card`: Giant hero metric (must map to a `claim_id`), context label, source attribution line.
   - `quote_card`: Pull-quote text, speaker name/role (must exist in `team_members` or approved `documents`), subtle brand frame.
   - `og_image`: 1200×630 blog header with category pill, article title, author avatar/name, and brand mark.
3. **Multi-Format Export**:
   - Satori outputs SVG -> `@resvg/resvg-js` rasterizes to PNG -> **Sharp** converts to target format:
     - **LinkedIn Carousel**: `pdf-lib` merges slide PNGs into a single sRGB PDF (enforcing LinkedIn's **≤ 100 MB** and **≤ 300 pages** limits).
     - **Instagram Carousel / Feed**: Sharp exports sRGB **JPEG** (quality 90, **≤ 8 MB** per item) at `1080×1350` (`4:5`) or `1080×1080` (`1:1`).
     - **X / OG**: PNG/WebP/JPEG (**≤ 5 MB**).

### 4.3 Generative AI Image/Video APIs & Brand Guardrails

1. **Provider Abstraction (`lib/creative/providers/`)**:
   - Unified interface: `generateMedia({ prompt, negativePrompt, aspectRatio, stylePreset, provider, seed? }) => { buffer, mimeType, width, height, costUsd, providerMeta }`.
   - **Prompt Sanitization & Brand Injection**: Prepends brand style directives (lighting, palette mood, composition) and appends negative prompts (`no distorted text, no watermarks, no competitor logos, no fake UI`).
   - **No Synthetic People as Real Customers**: System-level guardrail blocks prompts requesting photorealistic human portraits paired with testimonial/review contexts (FTC Endorsement Guides & Consumer Review Rule).
2. **Aspect Ratio & Safe-Zone Normalization (Sharp)**:
   - Supports canonical social aspect ratios:
     - `1:1` (`1080×1080`) — LinkedIn single image, Instagram square, X.
     - `4:5` (`1080×1350`) — Instagram feed & LinkedIn mobile-optimized portrait.
     - `9:16` (`1080×1920`) — Instagram Reels/Stories, YouTube Shorts, TikTok.
     - `16:9` (`1200×675` / `1200×630`) — X landscape, WordPress OG/hero, LinkedIn link preview.
   - Optional **Brand Frame Compositor**: Composites the company's SVG logo and subtle border/gradient scrim onto AI-generated backgrounds using Sharp `.composite()`, guaranteeing brand consistency even on diffusion outputs.
3. **C2PA Provenance & Machine-Readable Marking**:
   - Every AI-generated asset is signed with a **C2PA manifest** (using `c2pa-node` or provider-native C2PA metadata preserved through Sharp with `withMetadata()`) recording `{ creator: "Ai-CEO Creative Engine", model: provider, generated_at, business_id }`, satisfying EU AI Act Article 50(2).

### 4.4 Storage & Asset Lifecycle

- **Bucket**: Supabase Storage `media-assets` (private bucket with RLS by `business_id`).
- **Object Key**: `{business_id}/{year}-{month}/{asset_id}.{ext}` (e.g., `.../carousel.pdf`, `.../slide-01.jpg`).
- **Access Control**:
  - While `content_items.status` is `draft` or `in_review`, the Overview UI renders assets via short-lived **signed URLs** (15-minute TTL).
  - Upon `approved` -> `published`, connectors either upload the binary directly (LinkedIn, X) or copy/serve via a public CDN URL (Instagram Graph API requires a publicly fetchable HTTPS URL; WordPress uploads to `/wp-json/wp/v2/media`).

---

## 5. How to Add This to Ai-CEO (Exact Integration Points)

### 5.1 Postgres Schema Extensions (`supabase/migrations/`)

Extend `content_items` and add `media_assets` (preserving all existing columns documented in `docs/departments/marketing.md` §11):

```sql
-- 1. New table: media_assets
CREATE TABLE public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  content_id uuid REFERENCES public.content_items(id) ON DELETE SET NULL,
  engine text NOT NULL CHECK (engine IN ('satori', 'playwright', 'flux', 'imagen', 'gpt_image', 'ideogram')),
  kind text NOT NULL CHECK (kind IN ('image', 'carousel_pdf', 'carousel_slides', 'og_image', 'video')),
  aspect_ratio text NOT NULL CHECK (aspect_ratio IN ('1:1', '4:5', '9:16', '16:9')),
  mime_type text NOT NULL,
  width integer,
  height integer,
  file_size_bytes integer NOT NULL,
  storage_path text NOT NULL,
  slide_paths jsonb DEFAULT '[]'::jsonb, -- ordered array of slide storage paths for multi-image carousels
  prompt text,                          -- generation prompt or template id
  brand_tokens_version text,
  ai_generated boolean NOT NULL DEFAULT false,
  c2pa_manifest jsonb,                  -- provenance metadata for EU AI Act Art. 50
  cost_usd numeric(10, 4) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'rejected', 'published')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_media_assets_business_content ON public.media_assets (business_id, content_id);

-- 2. Extend content_items
ALTER TABLE public.content_items
  ADD COLUMN IF NOT EXISTS media_asset_ids uuid[] DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS claim_ids text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS pillar text,
  ADD COLUMN IF NOT EXISTS segment text,
  ADD COLUMN IF NOT EXISTS ai_generated boolean NOT NULL DEFAULT false;
```

**`businesses.profile` JSON extensions** (`lib/company/profile.ts`):
- `brand_tokens?: { primary_hex: string; accent_hex: string; surface_hex: string; font_family: string; logo_url?: string }`
- `ai_disclosure?: boolean` (already planned in `docs/departments/marketing.md` §11)

### 5.2 `REGISTRY` Tools (`lib/agents/registry.ts` & `lib/tools/marketing.ts`)

> Planned. Of the rows below, only `publish_social_post` and `publish_article` exist today, both with `{content_id}` and without media. `publish_social_post` posts text to LinkedIn only.

Add the following tools to `REGISTRY.marketing.tools` (keeping `draft` vs `publish` strictly separated):

| Tool Name | `public` Flag | Params | Implementation |
|---|---|---|---|
| `draft_lifecycle_email` | `false` | `{journey, step, segment, pillar, goal, media_asset_id?}` | Grounded LLM email step -> `content_items` (`kind: 'email'`) |
| `generate_visual_asset` | `false` | `{content_id?, kind, template?, prompt?, engine?, aspect_ratio, channel, claim_id?}` | Routes Satori/Playwright vs Flux/Ideogram/GPT Image/Imagen -> Sharp/C2PA -> `media_assets` |
| `render_carousel_pdf` | `false` | `{content_id, title, slides: [{heading, body, stat?, claim_id?}], aspect_ratio?}` | Satori + `@resvg/resvg-js` + `pdf-lib` (and individual JPEGs for IG) -> `media_assets` |
| `publish_social_post` | `true` | `{content_id}` (reads attached `media_asset_ids` from `content_items`) | Dispatches text + media to LinkedIn, X, or Instagram connectors |
| `publish_article` | `true` | `{content_id}` (uploads attached `og_image` to WP Media API) | Existing `createWordPressPost` + `featured_media` upload |

### 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`)

1. **`lib/policy/check.ts` (`checkPolicy`)**:
   - When `isPublic` is true and `item` is loaded from `content_items`, also load linked `media_assets` via `item.media_asset_ids`.
   - **Claim Grounding Check**: Run `unverifiedClaimsIn(item.body, item.claim_ids, messagingDoc)` -> if any numeric/metric claim lacks a valid `claim_id`, return `{ decision: "deny", reason: "unverified claim in draft" }`.
   - **Media & Provenance Check**:
     - If any attached `media_asset` has `ai_generated === true` and `c2pa_manifest` is null -> `deny` (`"AI-generated media missing C2PA provenance"`).
     - If `profile.ai_disclosure === true` and `item.ai_generated === true` and disclosure note is absent -> `require_approval` or auto-append disclosure note before approval.
     - Validate channel-specific constraints (e.g., Instagram JPEG ≤ 8 MB and `1:1`/`4:5`; LinkedIn PDF ≤ 100 MB; X image ≤ 5 MB).
   - Store visual check summary inside `content_items.gate` jsonb and log to `events` (`type: "publish_gate"`).
2. **`lib/policy/budget.ts`**:
   - Log every generative image/video API call to `events` (`type: "llm_call"`, `payload: { cost_usd, provider, engine, purpose: "generate_visual_asset" }`) so `spendBlockedReason` enforces `DAILY_COST_CAP_USD` and `campaigns.budget_usd` uniformly across text and visual generation.
3. **`lib/policy/expert-review.ts`**:
   - Regulated businesses (`profile.regulated === true`) require `content_items.reviewed_by` sign-off for **both** copy and attached `media_assets` (e.g., healthcare/fintech stat graphics).

### 5.4 Durable Workflows (`workflows/task-run.ts`)

- Wrap `generate_visual_asset` and `render_carousel_pdf` inside `"use step"` functions with exponential backoff for external image APIs (3 retries on HTTP 429/503).
- When `checkPolicy` returns `require_approval`, `approvalTimerWorkflow(taskId)` pauses execution until the founder approves/rejects in the Overview UI.

### 5.5 Connectors (`lib/connectors/`)

- **`lib/connectors/linkedin.ts`**:
  - Extend `postToLinkedIn(text, media?)`:
    - For `image`: `POST https://api.linkedin.com/rest/images?action=initializeUpload` -> `PUT` binary -> attach `urn:li:image:{id}` in `/rest/posts` (`content.media.id`).
    - For `carousel_pdf`: `POST https://api.linkedin.com/rest/documents?action=initializeUpload` -> `PUT` PDF binary -> attach `urn:li:document:{id}` in `/rest/posts`.
    - Keep `LinkedIn-Version` (`202611`) and `X-Restli-Protocol-Version: 2.0.0` headers and dry-run mode when env vars are unset.
- **`lib/connectors/instagram.ts`** (New):
  - Two-step Graph API container flow: `POST /{ig-user-id}/media` (with `is_carousel_item=true` for slides) -> `POST /{ig-user-id}/media` (`media_type=CAROUSEL`, `children=[...]`) -> `POST /{ig-user-id}/media_publish`. Enforces 200 calls/hr and checks `content_publishing_limit` (100 posts/24h).
- **`lib/connectors/x.ts`** (New):
  - OAuth 2.0 user-context (`media.write` + `tweet.write`) -> chunked `INIT` / `APPEND` (≤ 5 MB chunks) / `FINALIZE` -> `POST /2/tweets` with `media.media_ids`.
- **`lib/connectors/wordpress.ts`**:
  - Upload `og_image` to `/wp-json/wp/v2/media` first, then pass `featured_media: mediaId` to post creation.

### 5.6 UI Pages (`app/`)

- **Overview Approval Card**: Upgrade the `needs_approval` card to render:
  1. Full draft text + cited `claim_ids` badges (hover/click to inspect source URL/KPI).
  2. **Visual Preview**: High-res thumbnail for single images, interactive **slide-by-slide pager** for carousels, and a platform crop-frame toggle (`LinkedIn 4:5` / `X 16:9` / `IG 4:5`).
  3. **Provenance Badge**: `"Programmatic (Brand-Locked)"` or `"AI-Generated (C2PA Signed)"` + AI-disclosure status.
- **`/campaigns` & `/knowledge`**: Add a Media Asset Library tab per campaign and a structured Claims Library editor inside the `messaging` document view.

---

## 6. Risks, Guardrails, Compliance & Failure Modes

| Risk / Failure Mode | Impact | Code-Enforced Guardrail |
|---|---|---|
| **Hallucinated Statistics / Unsubstantiated Claims** | FTC Section 5 deception liability; brand credibility loss. | `lib/marketing/claims.ts` extracts all numbers/percentages/prices and **denies** drafts in `checkPolicy` unless mapped to an unexpired `claim_id` in `messaging` or `kpi_snapshots`. |
| **Synthetic Testimonials / Fake Reviews** | Direct violation of FTC Consumer Review Rule & Endorsement Guides. | Prompt sanitizer + `banned_phrases` blocks generative human portraits in testimonial/review contexts; `quote_card` only accepts real `team_members` or verified `documents` quotes. |
| **EU AI Act Art. 50 Non-Compliance** | Regulatory fines (enforceable Aug 2, 2026) for unmarked synthetic media. | All diffusion outputs (`flux`, `imagen`, `gpt_image`, `ideogram`) require C2PA manifest metadata (`c2pa_manifest IS NOT NULL`) and respect `profile.ai_disclosure`. |
| **Brand Drift / Unreadable Text in AI Images** | Off-brand colors, garbled typography. | Route text-heavy graphics to **Satori** (deterministic brand tokens + system fonts); use **Ideogram** only for stylized poster text; composite SVG logos via **Sharp**. |
| **Playwright OOM / Serverless Timeouts** | Worker crashes under concurrent carousel generation. | Satori + `@resvg/resvg-js` (~30–50 MB RAM) handles 90% of renders; Playwright runs only in a bounded, pooled worker with 10s timeouts. |
| **Social API Rate Limits & Oversized Payloads** | Failed publishes (`429` / `413`). | Pre-flight Sharp compression & size checks in `checkPolicy` (IG ≤ 8 MB JPEG; X ≤ 5 MB; LinkedIn PDF ≤ 100 MB); durable workflow backoff + dry-run fallback. |

---

## 7. Phased Implementation Roadmap

| Phase | Scope | Key Deliverables | Verification Criteria |
|---|---|---|---|
| **Phase 1: Grounded Text & Claims Library** | Zero-hallucination copy across all channels | Structured `claims` schema in `messaging` doc; `lib/marketing/claims.ts`; upgrade `draft_social_post`, `draft_newsletter`, `draft_community_reply`; add `draft_lifecycle_email`. | Unit tests (`claims.check.mjs`) confirm ungrounded numbers are blocked by `checkPolicy` before approval. |
| **Phase 2: Programmatic Creative Engine** | Brand-locked static & carousel rendering | `media_assets` migration; Supabase Storage connector; Satori + `@resvg/resvg-js` + `pdf-lib` + Sharp templates (`carousel`, `stat_card`, `quote_card`, `og_image`); `generate_visual_asset` & `render_carousel_pdf` tools. | Render a 7-slide LinkedIn PDF + 4:5 IG JPEG set in <500 ms; verify brand tokens and file-size limits. |
| **Phase 3: Publish Gate Preview & LinkedIn/WP Media** | Visual human-in-the-loop & first live media connectors | Overview approval card visual preview + carousel pager; `checkPolicy` media/aspect-ratio checks; LinkedIn Images/Documents API & WordPress `featured_media` upload. | Dry-run and sandbox LinkedIn post publishes a multi-page PDF carousel only after founder approval. |
| **Phase 4: Generative AI Providers & C2PA** | Diffusion APIs + regulatory provenance | `lib/creative/providers/` (Flux, Ideogram, GPT Image, Imagen 3); Sharp brand-frame compositor; C2PA manifest signing; cost logging to `events` (`DAILY_COST_CAP_USD`). | Generated image carries valid C2PA metadata, logs `cost_usd`, and fails `checkPolicy` if provenance is stripped. |
| **Phase 5: Multi-Platform & Feedback Loop** | Instagram, X, and creative performance attribution | `lib/connectors/instagram.ts` & `x.ts`; track engaged reach (saves, CTR, shares) per `media_asset_id` & `engine` in `campaigns` readouts and `lessons`. | End-to-end campaign readout compares carousel vs. single-image engagement and writes data-backed lessons. |

# Phase 3: Content & Visual Creative Engine Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade copy drafts to Messaging House-grounded generation and add a programmatic + generative Visual Creative Engine (`media_assets`) that produces brand-locked LinkedIn PDF carousels, stat/quote cards, and `1200x630` OG images with visual previews in the Overview approval inbox.

**Architecture:** Use MIT/Apache `satori` + `@resvg/resvg-js` + `sharp` + `pdf-lib` for fast, deterministic brand-locked graphics and PDF carousels; route optional photorealistic/text-poster requests to external APIs (Flux/Ideogram/GPT Image/Imagen) with `dry_run` fallback; attach C2PA provenance metadata and enforce channel media size limits in `checkPolicy()`.

**Tech Stack:** `satori`, `@resvg/resvg-js`, `sharp`, `pdf-lib`, Supabase Storage, Next.js 16.4, TypeScript.

**Spec:** [`docs/marketing-growth/03-content-and-creative-engine.md`](../../marketing-growth/03-content-and-creative-engine.md)

## Global Constraints

- **Deterministic templates by default:** Carousels, stat cards, quote cards, and OG images render locally via Satori/Sharp/PDF-lib at $0 API cost.
- **Channel byte & aspect limits:** Enforce LinkedIn PDF <= 100 MB, IG JPEG <= 8 MB, X image <= 5 MB inside `checkPolicy()`.
- **AI disclosure & provenance:** Record `ai_generated` and `c2pa_manifest` on `media_assets`.

## Review Focus

- **Oversized PDF carousel or wrong aspect ratio:** `renderCarouselPdf` exceeds channel limits or receives empty slides array -> return structured validation error.
- **Unescaped text breaking Satori SVG layout:** Long headlines (>140 chars) or special characters -> clamp/wrap cleanly in template helper.
- **Missing generative image API key:** `FLUX_API_KEY`/`IDEOGRAM_API_KEY` unset -> return `{ dry_run: true }` or fall back to Satori card without crashing.
- **Approval card missing visual preview:** Approver must see rendered thumbnail / carousel slide pager directly on Overview before clicking Approve.
- **No synthetic testimonials:** `draft_social_post` / `draft_lifecycle_email` must pass `validateClaims()` and `banned_phrases`.

---

### Task 1: `media_assets` Migration & Programmatic Visual Renderer

**Files:**
- Create: `supabase/migrations/20261207020000_media_assets.sql`, `lib/creative/render.ts`, `lib/creative/templates.ts`, `lib/creative/c2pa.ts`
- Modify: `package.json` (`satori`, `@resvg/resvg-js`, `sharp`, `pdf-lib`)
- Test: `lib/creative/render.check.mjs`

**Interfaces:**
- Produces: `renderSocialCard(opts)`, `renderCarouselPdf(slides)`, `buildC2paMetadata(...)`.

- [ ] **Step 1: Install `satori`, `@resvg/resvg-js`, `sharp`, `pdf-lib`**
- [ ] **Step 2: Write failing check `lib/creative/render.check.mjs`**
  Assert PNG magic bytes (`89 50 4E 47`) at `1200x630` for OG card and `%PDF-` header for multi-slide carousel PDF.
- [ ] **Step 3: Run `node lib/creative/render.check.mjs` to verify RED**
- [ ] **Step 4: Implement migration, `render.ts`, `templates.ts`, and `c2pa.ts`**
- [ ] **Step 5: Run `node lib/creative/render.check.mjs` to verify GREEN and commit**

### Task 2: Generative Router, Registry Tools & Approval Card Preview

**Files:**
- Create: `lib/creative/generate.ts`
- Modify: `lib/tools/marketing.ts`, `lib/agents/registry.ts`, `lib/policy/check.ts`, `app/page.tsx`
- Test: `lib/creative/generate.check.mjs`

**Interfaces:**
- Produces: `REGISTRY.marketing.tools`: `draft_lifecycle_email`, `generate_visual_asset`, `render_carousel_pdf`; channel media limit validation in `checkPolicy()`.

- [ ] **Step 1: Write failing check `lib/creative/generate.check.mjs`**
  Assert engine routing (`carousel -> satori`, `photo -> flux`, `text_poster -> ideogram`) and `dry_run` fallback.
- [ ] **Step 2: Run check to verify RED**
- [ ] **Step 3: Implement `generate.ts`, register tools, enforce media limits in `checkPolicy()`, and render previews in `app/page.tsx`**
- [ ] **Step 4: Run `node lib/creative/generate.check.mjs` to verify GREEN and commit**

### Task 3: Phase 3 Integration & Verification Gate

- [ ] **Step 1: Integration test — Generate visual asset + render carousel + inspect Overview preview**
  Verify `media_assets` row saved, `content_items.media_asset_ids` linked, `checkPolicy()` validates media limits, and Overview renders preview cleanly.
- [ ] **Step 2: Run `npm run lint` and `npm run build`**
  Expected: Exit `0`.

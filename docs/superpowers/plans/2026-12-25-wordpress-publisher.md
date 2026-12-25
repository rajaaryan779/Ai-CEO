# WordPress Publisher Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One approval puts an article on one WordPress site exactly once, and the app reports truthfully whether it was a practice run, a draft or live.

**Architecture:** All WordPress logic goes in `lib/connectors/wordpress.ts`, with relative imports only and an injectable `fetch`, so plain Node checks can run it. `lib/tools/marketing.ts` keeps the approval, daily limit and database updates. The post number is stored in the existing `content_items.seo` JSON under `wordpress`, so there is no migration.

**Tech Stack:** TypeScript, Node 22 type stripping for `*.check.mjs`, WordPress REST API v2, Supabase.

**Spec:** [`docs/superpowers/specs/2026-12-25-wordpress-publisher-design.md`](../specs/2026-12-25-wordpress-publisher-design.md)

## Global Constraints

- Start only after the team agrees the merge order. Branch from the agreed base. Never commit to `master` or a teammate's branch.
- Settings: `WORDPRESS_URL`, `WORDPRESS_USER`, `WORDPRESS_APP_PASSWORD`, `WORDPRESS_POST_STATUS=publish` (anything else means draft).
- The login is sent only to the configured public `https` site, with `redirect: "manual"`; any 3xx is an error. It never appears in an error, event, log or result.
- Never send a delete request, and never send `status: "draft"` for a post that already exists.
- Limit: 2 newly created posts per UTC day.
- No migration, no new npm dependency, no write to the shared Supabase in development or tests.
- Full testing before the pull request is opened (Shreeram's rule).

## Confirmed on a real WordPress 6.4.3 (throwaway copy, 2026-12-25)

- The marker comment and FAQ code are saved unchanged for an Editor. Drafts are found by slug with `status=any`, and leaving out `status` keeps a live post live.
- **An Author account loses the FAQ `<script>` tag, and its code then shows as visible text in the article.** It also cannot see or edit other people's drafts.
- WordPress trims spaces around a title.
- **A wrong password on the post list returns 400, not 401.** `GET /users/me?context=edit` returns 401 and also lists the account's permissions.
- A post in the bin still answers 200 with status `trash`, and is not found by its old slug.
- WordPress quietly adds `-2` to a slug that is already taken.

## Review Focus

- **Person edited the draft in WordPress, then it is sent again:** stop and keep their edits. (Task 2)
- **WordPress saved the post but the reply was lost:** find our own post; no second copy. (Task 2)
- **Only some of the three settings are filled in:** name the missing one, do not do a practice run. (Task 1)
- **Post is scheduled, private or pending in WordPress:** report that state; never call it live. (Tasks 2 and 3)
- **Security plugin answers with an HTML page and status 200:** a plain error, not a crash or a false success. (Task 1)

---

### Task 1: Settings and safe requests

**Files:** Modify `lib/connectors/wordpress.ts`. Create `lib/connectors/wordpress.check.mjs`.

**Produces:**

```ts
export type WordPressConfig = { site: string; user: string; password: string; publish: boolean };
export type WordPressSource = { mode: "live"; config: WordPressConfig } | { mode: "practice" };
export function resolveWordPress(env: Record<string, string | undefined>): WordPressSource;
export function destinationLine(env: Record<string, string | undefined>): string;
export type WpPost = { id: number; status: string; link: string; slug: string; date_gmt: string | null;
  title: { raw: string }; content: { raw: string } };
export class WordPressError extends Error { kind: "login" | "permission" | "missing" | "blocked" | "noReply" | "other" }
export function wpRequest(c: WordPressConfig, method: "GET" | "POST", path: string, body?: object,
  fetchImpl?: typeof fetch): Promise<unknown>;
```

- [x] **Step 1: Write the failing checks**
  - No settings gives `{ mode: "practice" }`. Each one or two of three throws, naming every missing setting.
  - `http://`, `localhost` and IP addresses throw `/public https/`. A trailing slash is removed.
  - `destinationLine`: `"Practice run: no site connected"`, `"Goes to: example.com, as a draft"`, `"Goes to: example.com, live"`, and the settings message (not a throw) when half set up.
  - 401 is `login`, 403 is `permission`, 404 is `missing`, 301 is `blocked`. No answer, any 5xx and a non-JSON 200 are `noReply`, because the post may have been saved.
  - For every error, neither the password nor its Base64 form is in `message`, even when the fake server echoes it.
- [x] **Step 2:** Run `node lib/connectors/wordpress.check.mjs`. Expected: FAIL, `resolveWordPress` is not exported.
- [x] **Step 3: Implement.** Reuse `isPublicHttpsUrl` from `../marketing/seo.ts`. Timeout 20 seconds. Build messages from our own text only, never from the response body.
- [x] **Step 4:** Run it again. Expected: exit 0.
- [x] **Step 5:** Commit `feat(publisher): WordPress settings and safe requests`.

### Task 2: Send once, update safely

**Files:** Modify the same two files.

**Produces:**

```ts
export type SentPost = { site: string; post_id: number; status: string; url: string; content_hash: string; sent_at: string };
export type SendResult = { post: SentPost; created: boolean; live_at: string | null };
export function sendArticle(c: WordPressConfig, contentId: string, a: Article, previous: SentPost | null,
  fetchImpl?: typeof fetch): Promise<SendResult>;
```

**Algorithm:**

0. Before anything else, read `/users/me?context=edit`. 401: wrong login. Without both `edit_others_posts` and `unfiltered_html`: stop with "This WordPress account needs the Editor role". Send nothing.
1. The body sent is the article plus `<!-- ai-ceo:{contentId} -->`. That marker is how the bot recognises its own post. `content_hash` is SHA-256 of the title and content that WordPress returns.
2. If `previous` is for this site, read `/posts/{id}?context=edit`. Missing or `trash`: stop. No marker, or a different hash: stop.
3. Otherwise read `/posts?slug={slug}&status=any&context=edit`. Our marker: continue only if its title and text are exactly what would be sent, because without a saved hash nothing else proves that nobody edited it. Someone else's post: stop. None: create.
4. Update sends `status: "publish"` only when `publish` is on and the post is a draft. Otherwise it leaves `status` out.
5. If a create gets no clear reply, repeat step 3's read once. Our post found: success with `created: true`. Not found, or the read fails: throw "WordPress did not answer, so the article may or may not be there. Check the site before trying again."

- [x] **Step 1: Write the failing checks** with an in-memory fake WordPress that records every request:
  - Wrong login and an Author account each stop before any write request. The fake answers 400 on the post list for a wrong login, as the real one does.
  - If WordPress returns a different slug from the one asked for, the summary shows the real link.
  - First send creates one draft, `created: true`, `live_at: null`. With `publish: true`, `status` is `publish` and `live_at` is the post's date.
  - Second send updates the same id, `created: false`; the fake still holds one post.
  - Create saved but reply lost: one post, success. Create and read both time out: the message above, and a later send still leaves one post.
  - Edited title or content: throws `/edited in WordPress/`, no write request made.
  - Slug used by another post: throws `/already uses/`, no write request made.
  - Deleted and trashed: throws `/deleted in WordPress/`, nothing created.
  - Updating a live post sends no `status`. A `private` or `future` post is not live.
  - `previous` from another site is ignored.
- [x] **Step 2:** Run the check. Expected: FAIL, `sendArticle` is not exported.
- [x] **Step 3: Implement**, (`createWordPressPost` stays until Task 3 replaces it).
- [x] **Step 4:** Run the check. Expected: exit 0.
- [x] **Step 5:** Commit `feat(publisher): send each article to WordPress once`.

### Task 3: Truthful status in the app

**Files:** Modify `lib/tools/marketing.ts`, `lib/agents/registry.ts`, `lib/marketing/bots.ts`, `lib/marketing/bots.check.mjs`, `lib/connectors/wordpress.ts` and its check.

**Consumes:** everything above. **Produces:**

```ts
export function articleOutcome(r: SendResult | null, title: string):
  { status: "approved" | "published"; clearSchedule: boolean; published_at: string | null; summary: string };
export function check_wordpress_posts(params: Record<string, unknown>, ctx?: ToolCtx): Promise<ToolResult>;
```

- [x] **Step 1: Write the failing checks** for `articleOutcome` (in `wordpress.ts`):
  - `null`: `approved`, schedule kept, summary starts `Practice run: nothing was sent`.
  - Draft: `approved`, schedule cleared, summary has `Saved as a draft in WordPress`.
  - Live: `published`, schedule cleared, summary has `Live at` and the link.
  - Private, pending and future: `approved`, summary names that state.
  - In `bots.check.mjs`: `botForTool("check_wordpress_posts") === "publisher"`.
- [x] **Step 2:** Run both checks. Expected: FAIL.
- [x] **Step 3: Implement `publish_article`.** Keep the SEO branch's FAQ code. Merge `seo.wordpress` without dropping other `seo` keys, and throw if that save fails. Log `publish_attempt` with `dry_run`, `created` and `url`, or `refused` with the reason on failure. Count the daily limit from today's events where `dry_run` is false and `created` is true. Updates skip the limit.
- [x] **Step 4: Implement `check_wordpress_posts`** `{}`: up to 20 of this business's articles that have `seo.wordpress` and are not published. Live ones are marked published with the real link and date. One missing post does not stop the rest. Register it as `reportOnly: true` and not `public`. In practice mode it says no site is connected.
- [x] **Step 5:** Run both checks. Expected: exit 0.
- [x] **Added while building:** the Publisher was never told which drafts exist, so its task prompt now lists the newest 20 (`lib/marketing/publishable.ts`).
- [x] **Step 6:** Commit `feat(publisher): report practice runs, drafts and live posts truthfully`.

### Task 4: Approval card and documents

**Files:** Modify `app/page.tsx`, `README.md`, `docs/marketing-growth/06-social-and-cms-publishing.md`, `docs/departments/marketing.md`. Add the design and this plan under `docs/superpowers/`.

- [x] **Step 1:** In the approval card, when the tool is `publish_article`, show `destinationLine(process.env)` under the draft heading.
- [x] **Step 2:** Update the documents: settings, the four results, the Editor role, and "not tested on a live site".
- [x] **Step 3:** Run `npm run lint` and `npm run build`. Expected: no new lint problems, build passes.
- [x] **Step 4:** Commit `docs(publisher): explain WordPress publishing`.

### Task 5: Full testing before the pull request

- [x] **Step 1:** Run every `*.check.mjs`. Expected: all pass, except any that already failed on the base because a site is blocked here.
- [x] **Step 2: Real WordPress.** Run Task 2's cases against the throwaway WordPress (Ubuntu's `wordpress` and `mariadb-server` packages, PHP's built-in server; this was shown to work). State in the pull request which WordPress version was tested.
- [x] **Step 3: Browser run** on a private copy with its own database: practice run, then the same article sent as a draft, approved again as an update, published in WordPress, then found by the check. Also: reject, wrong password, and a phone-size screen.
- [ ] **Step 4:** Test with Aarya's scheduler if it is in the base: a sent article is not queued again; a practice run is.
- [x] **Step 5:** Fresh review of the whole branch, fix important findings test-first, repeat Step 1.
- [ ] **Step 6:** Open a separate draft pull request that lists what was and was not tested.

Done on 2026-12-25 with WordPress 6.4.3 on a private copy. After the team's branches merge, repeat steps 1 to 3, then do steps 4 and 6.

**Added after the review:**
- Only the first answer to an approval counts (`resolveApproval`, so this applies to every bot), and one article can only be sent by one task at a time. The lock frees itself after 5 minutes if a send crashes.
- The approval card says when approving would update a post already in WordPress.
- A lost record is found by the hidden marker, even if the post's address name was changed.
- The Publisher's list includes live articles, so it can update them.
- Rejecting an update keeps a live article "published".

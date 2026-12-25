// Relative import only, so wordpress.check.mjs can run this file directly.
import { createHash } from "node:crypto";
import { isPublicHttpsUrl } from "../marketing/seo.ts";

// WordPress REST API: create a post (https://developer.wordpress.org/rest-api/reference/posts/#create-a-post),
// authenticated with an Application Password (Users -> Profile -> Application Passwords).
// Practice run (no network) until WORDPRESS_URL, WORDPRESS_USER and WORDPRESS_APP_PASSWORD are set.
// Posts land as WordPress drafts unless WORDPRESS_POST_STATUS=publish, so a person
// still presses Publish on the site. The Rank Math fields only take effect if the
// site exposes them over REST; the excerpt carries the meta description either way.

export type Article = { title: string; html: string; slug: string; seo_title: string; meta_description: string; focus_keyword: string };

// --- settings: the login stays in server settings, not in department_connections ---

export type WordPressConfig = { site: string; user: string; password: string; publish: boolean };
export type WordPressSource = { mode: "live"; config: WordPressConfig } | { mode: "practice" };

export function resolveWordPress(env: Record<string, string | undefined>): WordPressSource {
  const url = env.WORDPRESS_URL?.trim();
  const user = env.WORDPRESS_USER?.trim();
  const password = env.WORDPRESS_APP_PASSWORD?.trim();
  if (!url && !user && !password) return { mode: "practice" };
  if (!url || !user || !password) {
    const missing = [!url && "WORDPRESS_URL", !user && "WORDPRESS_USER", !password && "WORDPRESS_APP_PASSWORD"].filter(Boolean);
    throw new Error(`WordPress is only half set up. Missing in the server settings: ${missing.join(" and ")}.`);
  }
  const site = isPublicHttpsUrl(url) ? new URL(url) : null;
  if (!site || site.username || site.password || site.search || site.hash) {
    throw new Error("WORDPRESS_URL must be the site's public https:// address, with nothing after the path.");
  }
  return {
    mode: "live",
    config: {
      site: `${site.origin}${site.pathname}`.replace(/\/+$/, ""),
      user,
      password,
      publish: env.WORDPRESS_POST_STATUS?.trim() === "publish",
    },
  };
}

// Shown on the approval card, so a half-finished setup is a message, not a crash.
export function destinationLine(env: Record<string, string | undefined>, seo?: unknown): string {
  try {
    const source = resolveWordPress(env);
    if (source.mode === "practice") return "Practice run: no site connected";
    const host = source.config.site.replace("https://", "");
    const sent = sentPostFrom(seo);
    if (sent && sent.status !== "deleted") return `Updates the post already on ${host}. If it is live, readers see the change straight away.`;
    return `Goes to: ${host}, ${source.config.publish ? "live" : "as a draft"}`;
  } catch (err) {
    return (err as Error).message;
  }
}

// --- requests ---

// noReply: WordPress gave no clear answer, so a post may or may not have been saved.
export type WordPressErrorKind = "login" | "permission" | "missing" | "deleted" | "blocked" | "noReply" | "other";

export class WordPressError extends Error {
  kind: WordPressErrorKind;
  constructor(kind: WordPressErrorKind, message: string) {
    super(message);
    this.name = "WordPressError";
    this.kind = kind;
  }
}

// Messages are our own words only: a site can echo the login back in its reply.
export async function wpRequest(
  c: WordPressConfig,
  method: "GET" | "POST",
  path: string,
  body?: object,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  let res: Response;
  let text: string;
  try {
    res = await fetchImpl(`${c.site}/wp-json/wp/v2${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${c.user}:${c.password}`).toString("base64")}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      redirect: "manual", // a redirect could carry the login to another site
      signal: AbortSignal.timeout(20000),
    });
    text = await res.text();
  } catch {
    throw new WordPressError("noReply", "WordPress did not answer.");
  }
  if (res.status >= 300 && res.status < 400) {
    throw new WordPressError("blocked", "WordPress redirected the request. Check that WORDPRESS_URL is the site's exact address.");
  }
  if (res.status === 401) throw new WordPressError("login", "WordPress refused the login. Check WORDPRESS_USER and WORDPRESS_APP_PASSWORD.");
  if (res.status === 403) throw new WordPressError("permission", "WordPress did not allow this. Check the account's role and any security plugin.");
  if (res.status === 404) throw new WordPressError("missing", "WordPress could not find this. Check WORDPRESS_URL and that the site's REST API is on.");
  if (res.status >= 500) throw new WordPressError("noReply", `WordPress had a problem (error ${res.status}).`);
  if (!res.ok) throw new WordPressError("other", `WordPress refused the request (error ${res.status}).`);
  try {
    return JSON.parse(text);
  } catch {
    throw new WordPressError("noReply", "WordPress sent an unreadable reply. A security plugin may be blocking the request.");
  }
}

// --- sending an article once ---

type WpPost = { id: number; status: string; link: string; slug: string; date_gmt: string | null; title: string; content: string };

// What the app remembers about a post it sent (content_items.seo.wordpress).
export type SentPost = { site: string; post_id: number; status: string; url: string; content_hash: string; sent_at: string };
export type SendResult = { post: SentPost; created: boolean; live_at: string | null };

const UNSURE = "WordPress did not give a clear answer, so the article may or may not be there. Check the site before trying again.";
const EDITED = "The article was edited in WordPress, so it was not sent again and those edits are kept. Make further changes there.";
const DELETED = "The article was deleted in WordPress, so it was not sent again. Restore it there first if you want to update it.";

function toPost(raw: unknown): WpPost {
  const p = raw as { id?: unknown; status?: unknown; link?: unknown; slug?: unknown; date_gmt?: unknown; title?: { raw?: unknown }; content?: { raw?: unknown } } | null;
  if (typeof p?.id !== "number" || typeof p.status !== "string" || typeof p.title?.raw !== "string" || typeof p.content?.raw !== "string") {
    throw new WordPressError("noReply", "WordPress sent a reply that is not a post.");
  }
  return {
    id: p.id,
    status: p.status,
    link: typeof p.link === "string" ? p.link : "",
    slug: typeof p.slug === "string" ? p.slug : "",
    date_gmt: typeof p.date_gmt === "string" ? p.date_gmt : null,
    title: p.title.raw,
    content: p.content.raw,
  };
}

const hashOf = (p: { title: string; content: string }) => createHash("sha256").update(JSON.stringify([p.title, p.content])).digest("hex");
const isNoReply = (err: unknown) => err instanceof WordPressError && err.kind === "noReply";

function liveAt(p: WpPost): string | null {
  if (p.status !== "publish") return null;
  const at = new Date(`${p.date_gmt}Z`);
  return (Number.isNaN(at.getTime()) ? new Date() : at).toISOString();
}

// Other roles lose the FAQ code (its text then shows in the article) and can't see everyone's drafts.
export async function checkEditor(c: WordPressConfig, fetchImpl: typeof fetch = fetch): Promise<void> {
  const me = (await wpRequest(c, "GET", "/users/me?context=edit", undefined, fetchImpl)) as { capabilities?: Record<string, unknown> } | null;
  if (!me?.capabilities?.edit_others_posts || !me.capabilities.unfiltered_html) {
    throw new WordPressError("permission", "This WordPress account needs the Editor role. Nothing was sent.");
  }
}

export async function sendArticle(
  c: WordPressConfig,
  contentId: string,
  a: Article,
  previous: SentPost | null,
  fetchImpl: typeof fetch = fetch,
  beforeCreate: () => Promise<void> = async () => {},
): Promise<SendResult> {
  const call = (method: "GET" | "POST", path: string, body?: object) => wpRequest(c, method, path, body, fetchImpl);
  // The marker is how the bot recognises its own post when a reply was lost.
  const marker = `<!-- ai-ceo:${contentId} -->`;
  const slug = a.slug || `article-${contentId}`;
  const fields = {
    title: a.title.trim(), // WordPress trims it too, and the words are compared later
    content: `${a.html}\n${marker}`,
    excerpt: a.meta_description,
    meta: { rank_math_title: a.seo_title, rank_math_description: a.meta_description, rank_math_focus_keyword: a.focus_keyword },
  };
  const sameWords = (p: WpPost) => hashOf(p) === hashOf(fields);
  const result = (p: WpPost, created: boolean): SendResult => ({
    post: { site: c.site, post_id: p.id, status: p.status, url: p.link, content_hash: hashOf(p), sent_at: new Date().toISOString() },
    created,
    live_at: liveAt(p),
  });

  await checkEditor(c, fetchImpl);

  const readPost = async (id: number) => toPost(await call("GET", `/posts/${id}?context=edit`));
  const list = async (query: string) => {
    const found = await call("GET", `/posts?${query}&status=any&context=edit`);
    if (!Array.isArray(found)) throw new WordPressError("noReply", "WordPress sent an unreadable list of posts.");
    return found.map(toPost);
  };
  // The marker finds our post even after someone changed its address name.
  const findOwn = async () =>
    (await list(`search=${encodeURIComponent(`ai-ceo:${contentId}`)}`)).find((p) => p.content.includes(marker)) ?? null;

  const remembered = previous?.site === c.site ? previous : null;
  let existing: WpPost | null;
  if (remembered) {
    try {
      existing = await readPost(remembered.post_id);
    } catch (err) {
      if (err instanceof WordPressError && err.kind === "missing") throw new WordPressError("deleted", DELETED);
      throw err;
    }
    if (existing.status === "trash") throw new WordPressError("deleted", DELETED);
  } else {
    existing = await findOwn();
  }

  if (!existing) {
    if ((await list(`slug=${encodeURIComponent(slug)}`)).length) {
      throw new WordPressError("other", `Another WordPress post already uses the address name "${slug}". Nothing was sent.`);
    }
    await beforeCreate();
    try {
      return result(toPost(await call("POST", "/posts", { ...fields, slug, status: c.publish ? "publish" : "draft" })), true);
    } catch (err) {
      if (!isNoReply(err)) throw err;
      const saved = await findOwn().catch(() => null);
      if (!saved) throw new WordPressError("noReply", UNSURE);
      return result(saved, true);
    }
  }

  // Without a saved hash (the app lost its record) only an exact match proves nobody edited it.
  if (hashOf(existing) !== previous?.content_hash && !sameWords(existing)) throw new WordPressError("other", EDITED);

  // Status is only ever sent to take our own draft live; the slug stays, so links keep working.
  const update = c.publish && existing.status === "draft" ? { ...fields, status: "publish" } : fields;
  try {
    return result(toPost(await call("POST", `/posts/${existing.id}`, update)), false);
  } catch (err) {
    if (!isNoReply(err)) throw err;
    const now = await readPost(existing.id).catch(() => null);
    if (!now || !sameWords(now)) throw new WordPressError("noReply", UNSURE);
    return result(now, false);
  }
}

// --- what the app is told and remembers ---

export function sentPostFrom(seo: unknown): SentPost | null {
  const w = (seo as { wordpress?: Partial<SentPost> } | null)?.wordpress;
  return w && typeof w === "object" && typeof w.post_id === "number" && typeof w.site === "string" && typeof w.content_hash === "string"
    ? (w as SentPost)
    : null;
}

const NOT_LIVE: Record<string, string> = { private: "private", pending: "waiting for review", future: "scheduled" };

// Only a live post counts as published. A practice run keeps its planned time so it can be sent for real.
export function articleOutcome(
  r: SendResult | null,
  title: string,
): { status: "approved" | "published"; clearSchedule: boolean; published_at: string | null; summary: string } {
  if (!r) {
    const summary = `Practice run: nothing was sent. Connect a WordPress site to publish "${title}".`;
    return { status: "approved", clearSchedule: false, published_at: null, summary };
  }
  const { status, url } = r.post;
  if (r.live_at) {
    return { status: "published", clearSchedule: true, published_at: r.live_at, summary: `"${title}" is ${r.created ? "" : "updated and "}live. Live at ${url}` };
  }
  const summary =
    status === "draft"
      ? `${r.created ? "Saved as a draft in WordPress" : "Updated the draft in WordPress"}: "${title}". Open it there to publish: ${url}`
      : `"${title}" is in WordPress but not live. It is ${NOT_LIVE[status] ?? status} there: ${url}`;
  return { status: "approved", clearSchedule: true, published_at: null, summary };
}

// Reads one post sent earlier. Run checkEditor first, so a wrong login isn't mistaken for a deleted post.
export async function checkSentPost(
  c: WordPressConfig,
  sent: SentPost,
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: string; url: string; live_at: string | null }> {
  try {
    const p = toPost(await wpRequest(c, "GET", `/posts/${sent.post_id}?context=edit`, undefined, fetchImpl));
    if (p.status !== "trash") return { status: p.status, url: p.link, live_at: liveAt(p) };
  } catch (err) {
    if (!(err instanceof WordPressError && err.kind === "missing")) throw err;
  }
  return { status: "deleted", url: sent.url, live_at: null };
}

// Relative imports only, so custom-site.check.mjs can run this file directly.
import { createHmac } from "node:crypto";
import { isPublicHttpsUrl } from "../marketing/seo.ts";
import { hashWords, isNoReply, SiteError, siteMessages, type Article, type PostState, type SendResult, type SentPost } from "./article-types.ts";

// Sends articles to a website that is not WordPress (Next.js, Node.js, PHP, ...). The site runs a small
// receiver: docs/custom-website. Every message is signed with a shared secret, and the article's own id is
// its id on the site too, so sending it twice can't make two articles.

export type CustomSiteConfig = { url: string; site: string; secret: string; publish: boolean };

const MIN_SECRET = 32;

function receiverUrl(raw: string): URL | null {
  if (!URL.canParse(raw)) return null;
  const u = new URL(raw);
  const onThisComputer = u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  return (onThisComputer || isPublicHttpsUrl(raw)) && !u.username && !u.password && !u.hash ? u : null;
}

// null: no custom website is set up.
export function resolveCustomSite(env: Record<string, string | undefined>): CustomSiteConfig | null {
  const url = env.BLOG_SITE_URL?.trim();
  const secret = env.BLOG_SITE_SECRET?.trim();
  if (!url && !secret) return null;
  if (!url || !secret) {
    throw new Error(`Your website is only half set up. Missing in the server settings: ${url ? "BLOG_SITE_SECRET" : "BLOG_SITE_URL"}.`);
  }
  const u = receiverUrl(url);
  if (!u) throw new Error("BLOG_SITE_URL must be the public https:// address of the receiver on your website.");
  if (secret.length < MIN_SECRET) throw new Error(`BLOG_SITE_SECRET must be at least ${MIN_SECRET} characters.`);
  return { url: u.href, site: u.origin, secret, publish: env.BLOG_SITE_POST_STATUS?.trim() === "publish" };
}

export function signedHeaders(secret: string, body: string, seconds = Math.floor(Date.now() / 1000)): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-AiCEO-Timestamp": String(seconds),
    "X-AiCEO-Signature": `sha256=${createHmac("sha256", secret).update(`${seconds}.${body}`).digest("hex")}`,
  };
}

// version: the site's own mark for what it has saved now; it is sent back with a save.
type SitePost = Omit<Article, "slug"> & { status: string; url: string; published_at: string | null; version: string };
const WORDS = ["title", "html", "seo_title", "meta_description", "focus_keyword"] as const;
const hashOf = (p: Omit<Article, "slug">) => hashWords(...WORDS.map((f) => p[f]));

const { unsure: UNSURE, edited: EDITED, deleted: DELETED } = siteMessages("custom");
const UNREADABLE = "Your website sent an unreadable reply. Check that its Ai-CEO receiver is installed.";
const CHANGED = "The article changed on your website while it was being sent.";
const SLUG_TAKEN = "Another article on your website already uses this address name.";
const isWebAddress = (v: unknown): v is string => typeof v === "string" && URL.canParse(v) && /^https?:$/.test(new URL(v).protocol);

// Error messages are our own words only: a site can echo what it was sent.
async function request(c: CustomSiteConfig, id: string, message: object, fetchImpl: typeof fetch): Promise<SitePost | null> {
  const body = JSON.stringify({ ...message, id });
  let res: Response;
  let text: string;
  try {
    res = await fetchImpl(c.url, {
      method: "POST",
      headers: signedHeaders(c.secret, body),
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    text = await res.text();
  } catch {
    throw new SiteError("noReply", "Your website did not answer.");
  }
  if (res.status >= 300 && res.status < 400) {
    throw new SiteError("blocked", "Your website redirected the request. Check that BLOG_SITE_URL is the receiver's exact address.");
  }
  if (res.status === 401) throw new SiteError("login", "Your website refused the signature. Check that both sides use the same secret and that both clocks are right.");
  if (res.status === 403) throw new SiteError("permission", "Your website did not allow the request. A firewall may be blocking it.");
  if (res.status === 404 || res.status === 405) throw new SiteError("missing", "The Ai-CEO receiver was not found on your website. Check BLOG_SITE_URL.");
  if (res.status >= 500) throw new SiteError("noReply", `Your website had a problem (error ${res.status}).`);
  if (res.status === 412) throw new SiteError("other", CHANGED);
  if (res.status === 409) throw new SiteError("other", SLUG_TAKEN);
  if (!res.ok) throw new SiteError("other", `Your website refused the article (error ${res.status}).`);

  let post: Record<string, unknown> | null | undefined;
  try {
    post = (JSON.parse(text) as { post?: Record<string, unknown> | null } | null)?.post;
  } catch {
    throw new SiteError("noReply", UNREADABLE);
  }
  if (post === null) return null;
  // The status is shown to the bot later, so only a plain word is accepted.
  if (!post || post.id !== id || typeof post.status !== "string" || !/^[a-z_-]{1,20}$/.test(post.status) || typeof post.version !== "string") {
    throw new SiteError("noReply", UNREADABLE);
  }
  const words = Object.fromEntries(WORDS.map((f) => [f, post[f]]));
  if (Object.values(words).some((w) => typeof w !== "string")) throw new SiteError("noReply", UNREADABLE);
  const live = post.status === "published" || post.status === "publish";
  if (live && !isWebAddress(post.url)) throw new SiteError("noReply", UNREADABLE);
  return {
    ...(words as Omit<Article, "slug">),
    status: live ? "publish" : post.status,
    url: isWebAddress(post.url) ? post.url : "",
    published_at: typeof post.published_at === "string" ? post.published_at : null,
    version: post.version,
  };
}

function liveAt(p: SitePost): string | null {
  if (p.status !== "publish") return null;
  const at = new Date(p.published_at ?? "");
  return (Number.isNaN(at.getTime()) ? new Date() : at).toISOString();
}

export async function sendToCustomSite(
  c: CustomSiteConfig,
  contentId: string,
  a: Article,
  previous: SentPost | null,
  fetchImpl: typeof fetch = fetch,
  beforeCreate: () => Promise<void> = async () => {},
): Promise<SendResult> {
  const article = { ...a, title: a.title.trim(), slug: a.slug || `article-${contentId}` };
  const wanted = hashOf(article);
  const read = () => request(c, contentId, { action: "get" }, fetchImpl);
  const result = (p: SitePost, created: boolean): SendResult => ({
    post: {
      kind: "custom",
      site: c.site,
      post_id: contentId,
      status: p.status,
      url: p.url,
      content_hash: hashOf(p),
      sent_at: new Date().toISOString(),
    },
    created,
    live_at: liveAt(p),
  });

  const existing = await read();
  if (existing?.status === "deleted" || (!existing && previous?.kind === "custom" && previous.site === c.site)) {
    throw new SiteError("deleted", DELETED);
  }
  if (existing) {
    // Without a saved hash (the app lost its record) only an exact match proves nobody edited it.
    const now = hashOf(existing);
    if (now !== previous?.content_hash && now !== wanted) throw new SiteError("other", EDITED);
  } else {
    await beforeCreate();
  }

  // Status is only ever sent for a new article or to take our own draft live.
  const status = existing ? (c.publish && existing.status === "draft" ? "published" : undefined) : c.publish ? "published" : "draft";
  try {
    const saved = await request(c, contentId, { action: "save", status, article, expects: existing?.version ?? null }, fetchImpl);
    if (!saved) throw new SiteError("noReply", UNREADABLE);
    return result(saved, !existing);
  } catch (err) {
    if (err instanceof SiteError && err.message === SLUG_TAKEN) {
      throw new SiteError("other", `Another article on your website already uses the address name "${article.slug}". Nothing was sent.`);
    }
    const changed = err instanceof SiteError && err.message === CHANGED;
    if (!changed && !isNoReply(err)) throw err;
    const now = await read().catch(() => null);
    if (now?.status === "deleted") throw new SiteError("deleted", DELETED);
    if (!now || hashOf(now) !== wanted) throw changed ? new SiteError("other", EDITED) : new SiteError("noReply", UNSURE);
    return result(now, !existing);
  }
}

// Reads one article sent earlier. An error is thrown, not reported as "deleted".
export async function checkOnCustomSite(c: CustomSiteConfig, sent: SentPost, fetchImpl: typeof fetch = fetch): Promise<PostState> {
  const p = await request(c, String(sent.post_id), { action: "get" }, fetchImpl);
  if (!p || p.status === "deleted") return { status: "deleted", url: sent.url, live_at: null };
  return { status: p.status, url: p.url, live_at: liveAt(p) };
}

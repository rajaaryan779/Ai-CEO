// Relative import only, so wordpress.check.mjs can run this file directly.
import { isPublicHttpsUrl } from "../marketing/seo.ts";

// WordPress REST API: create a post (https://developer.wordpress.org/rest-api/reference/posts/#create-a-post),
// authenticated with an Application Password (Users -> Profile -> Application Passwords).
// Dry run (no network) until WORDPRESS_URL, WORDPRESS_USER and WORDPRESS_APP_PASSWORD are all set.
// Posts land as WordPress drafts unless WORDPRESS_POST_STATUS=publish, so a person
// still presses Publish on the site. The Rank Math fields only take effect if the
// site exposes them over REST; the excerpt carries the meta description either way.

export type Article = { title: string; html: string; slug: string; seo_title: string; meta_description: string; focus_keyword: string };

export type WordPressResult =
  | { dry_run: true; would_send: { site: string | null; status: string; title: string; slug: string } }
  | { dry_run: false; post_id: number; status: string; url: string };

export async function createWordPressPost(a: Article): Promise<WordPressResult> {
  const site = process.env.WORDPRESS_URL?.replace(/\/$/, "");
  const user = process.env.WORDPRESS_USER;
  const password = process.env.WORDPRESS_APP_PASSWORD;
  const status = process.env.WORDPRESS_POST_STATUS === "publish" ? "publish" : "draft";
  if (!site || !user || !password) return { dry_run: true, would_send: { site: site ?? null, status, title: a.title, slug: a.slug } };

  const res = await fetch(`${site}/wp-json/wp/v2/posts`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: a.title,
      content: a.html,
      slug: a.slug,
      status,
      excerpt: a.meta_description,
      meta: { rank_math_title: a.seo_title, rank_math_description: a.meta_description, rank_math_focus_keyword: a.focus_keyword },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status !== 201) throw new Error(`WordPress refused the post (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const post = (await res.json()) as { id: number; status: string; link: string };
  return { dry_run: false, post_id: post.id, status: post.status, url: post.link };
}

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
export function destinationLine(env: Record<string, string | undefined>): string {
  try {
    const source = resolveWordPress(env);
    if (source.mode === "practice") return "Practice run: no site connected";
    return `Goes to: ${source.config.site.replace("https://", "")}, ${source.config.publish ? "live" : "as a draft"}`;
  } catch (err) {
    return (err as Error).message;
  }
}

// --- requests ---

// noReply: WordPress gave no clear answer, so a post may or may not have been saved.
export type WordPressErrorKind = "login" | "permission" | "missing" | "blocked" | "noReply" | "other";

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

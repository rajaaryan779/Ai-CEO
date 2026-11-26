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

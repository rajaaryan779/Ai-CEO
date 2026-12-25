# Publish articles on a website that is not WordPress

Ai-CEO can send approved articles to any website that can run a small piece of code: Next.js, Node.js, PHP, Python and so on. A developer adds a receiver to the site once. After that, publishing works the same way as with WordPress: you approve, the article arrives, and sending it again updates the same article.

| Your site | Ready code |
|---|---|
| Next.js | [Step 3a](#3a-nextjs-app-router) |
| Node.js, Express | [Step 3b](#3b-nodejs-without-a-framework) |
| PHP | [`php`](php/README.md) |
| Laravel | [`laravel`](laravel/README.md) |
| Python: Django, Flask | [`python`](python/README.md) |
| Anything else | Write it from [step 3c](#3c-any-other-language) |

If you can't add code to the site (Medium, a guest blog), use **Campaigns > Articles ready to copy** instead.

## 1. Make a secret

Both sides share one secret of at least 32 characters. Make one with:

```bash
openssl rand -hex 32
```

## 2. Settings in Ai-CEO

| Server setting | Value |
|---|---|
| `BLOG_SITE_URL` | The receiver's address, such as `https://example.com/api/ai-ceo` |
| `BLOG_SITE_SECRET` | The secret from step 1 |
| `BLOG_SITE_POST_STATUS` | Leave empty to send drafts. Set to `publish` to go live after your approval |

`http://localhost` also works, for trying it on your own computer. An article has one main website, so don't set the `WORDPRESS_` settings at the same time. The Connections screen is not used for this yet.

If your site has no way to review and publish drafts, use `publish`. The approval in Ai-CEO is then the last check.

## 3a. Next.js (App Router)

Copy [`receiver.mjs`](receiver.mjs) and [`file-store.mjs`](file-store.mjs) into a `lib` folder, and set `AI_CEO_SECRET` and `SITE_URL` (such as `https://example.com`) on the site.

`lib/blog.js`

```js
import { join } from "node:path";
import { fileStore } from "./file-store.mjs";

export const blog = fileStore({ folder: join(process.cwd(), "articles"), site: process.env.SITE_URL });
```

`app/api/ai-ceo/route.js`

```js
import { revalidatePath } from "next/cache";
import { blog } from "../../../lib/blog";
import { createReceiver } from "../../../lib/receiver.mjs";

export async function POST(request) {
  const response = await createReceiver({ secret: process.env.AI_CEO_SECRET, store: blog })(request);
  if (response.ok) revalidatePath("/blog", "layout"); // readers see changes straight away
  return response;
}
```

`app/blog/[slug]/page.js`

```js
import { notFound } from "next/navigation";
import { blog } from "../../../lib/blog";

export const dynamic = "force-dynamic";

async function find(params) {
  const slug = decodeURIComponent((await params).slug);
  return (await blog.all()).find((p) => p.slug === slug && p.status === "published");
}

export async function generateMetadata({ params }) {
  const post = await find(params);
  return post ? { title: post.seo_title, description: post.meta_description, alternates: { canonical: blog.url(post) } } : {};
}

export default async function ArticlePage({ params }) {
  const post = await find(params);
  if (!post) notFound();
  return (
    <article>
      <h1>{post.title}</h1>
      <div dangerouslySetInnerHTML={{ __html: post.html }} />
    </article>
  );
}
```

`file-store.mjs` keeps one file per article. **Vercel, Netlify and similar hosts don't keep written files.** There, replace it with your database: write the same functions (`get`, `slugTaken`, `save`, `url`, `all`). Give the address name (`slug`) a unique index. `save(post, version)` must check the version and write in one transaction with the row locked, and return `false` if `versionOf` the saved row is no longer `version`.

If people edit articles on the site, their edits must go to the same place `get` reads from. That is how Ai-CEO notices them.

## 3b. Node.js without a framework

```js
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { fileStore } from "./file-store.mjs";
import { createReceiver } from "./receiver.mjs";

const blog = fileStore({ folder: "articles", site: process.env.SITE_URL });
const receive = createReceiver({ secret: process.env.AI_CEO_SECRET, store: blog });

createServer(async (req, res) => {
  if (req.url !== "/api/ai-ceo") return res.writeHead(404).end();
  try {
    const answer = await receive(
      new Request("http://site/api/ai-ceo", {
        method: req.method,
        headers: req.headers,
        body: req.method === "POST" ? Readable.toWeb(req) : undefined,
        duplex: "half",
      }),
    );
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  } catch (err) {
    console.error(err);
    res.writeHead(500).end();
  }
}).listen(process.env.PORT ?? 3001);
```

In Express, use `express.raw({ type: "application/json" })` on this route and pass `req.body` as the body. The signature covers the exact text that was sent, so a body that was already parsed won't match.

## 3c. Any other language

PHP, Laravel and Python have ready code, see the table at the top. This is for the rest.

Accept `POST` with JSON at one address.

**Check the signature first.** `X-AiCEO-Signature` is `sha256=` followed by the hex HMAC-SHA256 of `{X-AiCEO-Timestamp}.{raw body}`, using the secret. Compare in constant time, and refuse a timestamp more than 5 minutes off. Answer `401` if either is wrong.

| Message | What to do |
|---|---|
| `{"action":"get","id"}` | Answer with the saved article, or `{"post":null}` if there has never been one |
| `{"action":"save","id","status","article","expects"}` | Save under `id`, replacing the old version, but only if `expects` is still the current `version` (`null` means there must be no article yet). Otherwise answer `412` and save nothing. `status` is `draft` or `published`; if it is missing, keep the current one. Keep the old address name on updates |

`article` has `title`, `html`, `slug`, `seo_title`, `meta_description` and `focus_keyword`.

Always answer `200` with the article as it is now:

```json
{ "post": { "id": "…", "status": "draft", "url": "https://example.com/blog/…", "title": "…", "html": "…", "slug": "…", "seo_title": "…", "meta_description": "…", "focus_keyword": "…", "published_at": null, "version": "…" } }
```

- Return the text you really have saved, in every field. That is how Ai-CEO notices that a person edited the article, and leaves it alone.
- `version` is any text that changes whenever anything about the article changes, such as a hash or a counter.
- Never show drafts or deleted articles to readers.
- `status` is one lowercase word.
- If you can't read your saved articles, answer `500`. `{"post":null}` means there is no article.
- `published_at` is an ISO date once the article is live.
- Use the status `deleted` for an article someone removed.
- Answer `409` if another article already uses the address name.

## Check that it works

1. Ask the Publisher to publish an approved article. The approval card should say `Goes to: example.com, as a draft` (or `live`).
2. Approve it, then open the article on your site.
3. Send it again. There should still be one article.
4. If you publish drafts on the site, ask the Publisher to check which articles are live.

| Message | Likely cause |
|---|---|
| Refused the signature | The secrets differ, a clock is wrong, or the site parsed the body before checking it |
| Receiver was not found | `BLOG_SITE_URL` is wrong, or the site was not deployed again |
| Redirected the request | Use the exact address, including `www` if the site uses it |

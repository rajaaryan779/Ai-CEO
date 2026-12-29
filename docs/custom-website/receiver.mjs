// Receives articles from Ai-CEO on your own website. Copy this file into the site; it needs Node 18+
// and no packages. You give it a secret and a store (see file-store.mjs and README.md).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 300;
const MAX_BYTES = 2_000_000;
const FIELDS = ["title", "html", "slug", "seo_title", "meta_description", "focus_keyword"];

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Changes whenever anything about the saved post changes. null: there is no post.
export const versionOf = (post) => (post ? createHash("sha256").update(JSON.stringify(post)).digest("hex") : null);

function signedByAiCeo(request, body, secret) {
  const time = request.headers.get("x-aiceo-timestamp") ?? "";
  if (!/^\d+$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(`${time}.${body}`).digest("hex")}`);
  const given = Buffer.from(request.headers.get("x-aiceo-signature") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// null: too large. Stops reading at the limit, because anyone can send to this address.
async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// store.get(id)              -> the saved post, or null if there is none. Throws if it can't tell
// store.slugTaken(slug, id)  -> true if a DIFFERENT post uses this address name
// store.save(post, version)  -> saves it under post.id, replacing the old one, only if versionOf(the saved
//                               post) is still `version`. Returns false, saving nothing, if it is not
// store.url(post)            -> the full address readers open
export function createReceiver({ secret, store }) {
  if (!secret || secret.length < 32) throw new Error("The Ai-CEO secret must be at least 32 characters.");
  const view = (p) => ({
    id: p.id,
    status: p.status,
    url: store.url(p),
    ...Object.fromEntries(FIELDS.map((f) => [f, p[f]])),
    published_at: p.published_at ?? null,
    version: versionOf(p),
  });

  return async function receive(request) {
    if (request.method !== "POST") return reply({ error: "use POST" }, 405);
    const body = await readBody(request);
    if (body === null) return reply({ error: "too large" }, 413);
    if (!signedByAiCeo(request, body, secret)) return reply({ error: "bad signature" }, 401);

    let message;
    try {
      message = JSON.parse(body);
    } catch {
      return reply({ error: "not JSON" }, 400);
    }
    const { action, id, status, article, expects } = message ?? {};
    if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return reply({ error: "bad id" }, 400);

    const old = await store.get(id);
    if (action === "get") return reply({ post: old ? view(old) : null });
    if (action !== "save") return reply({ error: "unknown action" }, 400);

    if (!FIELDS.every((f) => typeof article?.[f] === "string")) return reply({ error: "bad article" }, 400);
    if (status !== undefined && status !== "draft" && status !== "published") return reply({ error: "bad status" }, 400);
    // Someone changed the article after Ai-CEO last read it: keep their version.
    const version = versionOf(old);
    if (expects !== version) return reply({ error: "changed" }, 412);

    const next = { ...old, id, status: status ?? old?.status ?? "draft" };
    for (const f of FIELDS) next[f] = article[f];
    if (old) next.slug = old.slug; // links to the article keep working
    if (!/^[\p{L}\p{N}_-]{1,200}$/u.test(next.slug)) return reply({ error: "bad slug" }, 400);
    if (await store.slugTaken(next.slug, id)) return reply({ error: "slug taken" }, 409);
    if (next.status === "published") next.published_at ??= new Date().toISOString();
    if ((await store.save(next, version)) === false) return reply({ error: "changed" }, 412);
    return reply({ post: view(next) });
  };
}

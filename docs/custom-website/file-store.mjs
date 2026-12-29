// The simplest store: one JSON file per article. Fine for one server with a normal disk.
// Hosts such as Vercel and Netlify don't keep written files; use your database there instead.
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { versionOf } from "./receiver.mjs";

// Only "it isn't there" means there is nothing. Any other problem must not look like a missing article.
const ifMissing = (value) => (err) => {
  if (err.code === "ENOENT") return value;
  throw err;
};

export function fileStore({ folder, site }) {
  const fileOf = (id) => join(folder, `${id}.json`);
  const get = async (id) => {
    const text = await readFile(fileOf(id), "utf8").catch(ifMissing(null));
    // Windows also answers "not there" when the folder is really a file.
    if (text === null && (await stat(folder).catch(ifMissing(null)))?.isDirectory() === false) throw new Error(`${folder} is not a folder`);
    return text === null ? null : JSON.parse(text);
  };
  const all = async () => {
    const names = (await readdir(folder).catch(ifMissing([]))).filter((n) => n.endsWith(".json"));
    const posts = await Promise.all(
      names.map((n) =>
        get(n.slice(0, -".json".length)).catch((err) => {
          console.error(`Could not read the article ${n}: ${err.message}`); // the other articles still work
          return null;
        }),
      ),
    );
    return posts.filter(Boolean);
  };
  const url = (post) => {
    if (!URL.canParse(site ?? "")) throw new Error("Set SITE_URL to the address of this website.");
    return `${site.replace(/\/+$/, "")}/blog/${encodeURIComponent(post.slug)}`;
  };
  const write = async (post, version) => {
    if (versionOf(await get(post.id)) !== version) return false;
    const draft = `${fileOf(post.id)}.${randomUUID()}.tmp`;
    await writeFile(draft, JSON.stringify(post, null, 2));
    await rename(draft, fileOf(post.id)); // a crash can't leave half an article
    return true;
  };
  let last = Promise.resolve();
  return {
    all,
    get,
    url,
    slugTaken: async (slug, id) => (await all()).some((p) => p.slug === slug && p.id !== id),
    save: async (post, version) => {
      url(post); // a missing SITE_URL is noticed before anything is saved
      await mkdir(folder, { recursive: true });
      const mine = last.then(() => write(post, version)); // one at a time, so the version can't change in between
      last = mine.catch(() => {});
      return mine;
    },
  };
}

// The simplest store: one JSON file per article. Fine for one server with a normal disk.
// Hosts such as Vercel and Netlify don't keep written files; use your database there instead.
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export function fileStore({ folder, site }) {
  const all = async () => {
    const names = await readdir(folder).catch(() => []);
    return Promise.all(names.filter((n) => n.endsWith(".json")).map(async (n) => JSON.parse(await readFile(join(folder, n), "utf8"))));
  };
  return {
    all,
    get: async (id) => (await all()).find((p) => p.id === id) ?? null,
    slugTaken: async (slug, id) => (await all()).some((p) => p.slug === slug && p.id !== id),
    save: async (post) => {
      await mkdir(folder, { recursive: true });
      const file = join(folder, `${post.id}.json`);
      const draft = `${file}.${randomUUID()}.tmp`;
      await writeFile(draft, JSON.stringify(post, null, 2));
      await rename(draft, file); // a crash can't leave half an article
    },
    url: (post) => `${site.replace(/\/+$/, "")}/blog/${encodeURIComponent(post.slug)}`,
  };
}

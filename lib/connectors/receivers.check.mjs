import { fileURLToPath } from "node:url";
// Run: node lib/connectors/receivers.check.mjs
// Starts the PHP and Python receivers from docs/custom-website and sends articles to them with the app's own code.
// Another receiver whose articles are in SQLite: node lib/connectors/receivers.check.mjs <url> <secret> <database file>
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { resolveCustomSite, sendToCustomSite, checkOnCustomSite, signedHeaders } from "./custom-site.ts";

const DOCS = fileURLToPath(new URL("../../docs/custom-website/", import.meta.url));
const SECRET = "s3cret-".repeat(6);
const ID = "11111111-2222-3333-4444-555555555555";
const OTHER = "99999999-2222-3333-4444-555555555555";
const article = {
  title: `A & B "guide" – café 🚀`,
  html: '<h2>Q &amp; A</h2>\n<p>5 < 6 & C:\\path/x</p>  \r\n<script type="application/ld+json">{"t":"a\\"b"}</script>\n',
  slug: "guide-é",
  seo_title: "SEO ",
  meta_description: "",
  focus_keyword: "k",
};

export async function checkReceiver(url, secret, sql) {
  const config = resolveCustomSite({ BLOG_SITE_URL: url, BLOG_SITE_SECRET: secret });
  const live = { ...config, publish: true };
  const send = (previous, o = {}, c = config, f = fetch, id = ID) => sendToCustomSite(c, id, { ...article, ...o }, previous, f);
  const row = (id = ID) => sql(`select * from ai_ceo_articles where id = '${id}'`)[0];
  const post = (message, headers) => {
    const body = typeof message === "string" ? message : JSON.stringify(message);
    return fetch(url, { method: "POST", body, headers: headers ?? signedHeaders(secret, body) });
  };
  const page = async (address) => {
    const res = await fetch(address);
    return { status: res.status, text: await res.text() };
  };
  sql("delete from ai_ceo_articles");

  // only our own signed, recent messages are accepted
  const hello = JSON.stringify({ action: "get", id: ID });
  const now = Math.floor(Date.now() / 1000);
  for (const headers of [{}, signedHeaders("x".repeat(40), hello), signedHeaders(secret, hello, now - 600), signedHeaders(secret, `${hello} `), { ...signedHeaders(secret, hello), "X-AiCEO-Timestamp": "x" }]) {
    assert.equal((await post(hello, headers)).status, 401);
  }
  assert.ok([404, 405].includes((await fetch(url)).status), "reading the address does nothing");
  assert.equal((await post("x".repeat(2_000_001))).status, 413);
  for (const bad of ["not json", "[]", "null", '"text"', { action: "get", id: "../../etc/x" }, { action: "get", id: `${ID}\n` }, { action: "drop", id: ID }, { action: "save", id: ID }, { action: "save", id: ID, article: { ...article, title: 5 }, expects: null }, { action: "save", id: ID, status: "live", article, expects: null }, { action: "save", id: ID, article: { ...article, slug: "../x" }, expects: null }]) {
    assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal(sql("select count(*) as n from ai_ceo_articles")[0].n, 0);

  // draft, update, live; the text arrives exactly as sent
  const first = await send(null);
  assert.deepEqual([first.created, first.post.status, first.live_at], [true, "draft", null]);
  for (const [field, text] of Object.entries(article)) assert.equal(row()[field], text, field);
  assert.equal((await page(first.post.url)).status, 404, "readers can't see a draft");
  const second = await send(first.post, { html: "<p>Better</p>", slug: "new-slug" });
  assert.deepEqual([second.created, row().html, row().slug], [false, "<p>Better</p>", article.slug]);
  const third = await send(second.post, {}, live);
  assert.ok(Math.abs(Date.parse(third.live_at) - Date.now()) < 60_000, third.live_at);
  const shown = await page(third.post.url);
  assert.equal(shown.status, 200);
  assert.ok(shown.text.includes(article.html.trim()) && /<h1>A &amp; B/.test(shown.text), shown.text);
  assert.match(shown.text, /<title>SEO/);
  const fourth = await send(third.post);
  assert.deepEqual([fourth.post.status, fourth.live_at], ["publish", third.live_at]);
  assert.equal((await send(null)).created, false, "found again after the app lost its record");
  assert.equal((await checkOnCustomSite(config, fourth.post)).live_at, third.live_at);
  assert.equal(sql("select count(*) as n from ai_ceo_articles")[0].n, 1);

  // the address name belongs to another article
  await assert.rejects(send(null, {}, config, fetch, OTHER), /already uses the address name/);

  // a person's edits are kept, also when made while the bot is sending
  for (const field of ["title", "html", "seo_title", "meta_description", "focus_keyword"]) {
    const before = row()[field];
    sql(`update ai_ceo_articles set ${field} = 'Person' where id = '${ID}'`);
    await assert.rejects(send(fourth.post), /edited on your website/, field);
    sql(`update ai_ceo_articles set ${field} = '${before.replaceAll("'", "''")}' where id = '${ID}'`);
  }
  for (const [change, message] of [["html = 'Person'", /edited/], ["slug = 'renamed'", /edited/], ["status = 'deleted'", /deleted/]]) {
    sql(`delete from ai_ceo_articles`);
    const { post: sent } = await send(null, {}, live);
    const during = async (u, init) => {
      if (JSON.parse(init.body).action === "save") sql(`update ai_ceo_articles set ${change} where id = '${ID}'`);
      return fetch(u, init);
    };
    await assert.rejects(send(sent, { html: "<p>Bot</p>" }, live, during), message);
    assert.notEqual(row().html, "<p>Bot</p>", change);
  }
  assert.equal((await page(third.post.url)).status, 404, "readers can't see a deleted article");
  await assert.rejects(send(fourth.post), /deleted on your website/);

  // many saves at the same moment: one wins, none is lost without a word
  sql("delete from ai_ceo_articles");
  for (const round of ["new", "update"]) {
    const { post: saved } = await (await post(hello)).json();
    const answers = await Promise.all(
      Array.from({ length: 8 }, (_, i) => post({ action: "save", id: ID, article: { ...article, html: `${round} ${i}` }, expects: saved?.version ?? null }).then(async (r) => ({ i, status: r.status, body: await r.text() }))),
    );
    const won = answers.filter((a) => a.status === 200);
    assert.equal(won.length, 1, JSON.stringify(answers.map((a) => a.status)));
    assert.equal(row().html, `${round} ${won[0].i}`);
    assert.ok(!JSON.stringify(answers).includes(secret));
  }
}

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function local(name, prepare) {
  const folder = await mkdtemp(join(tmpdir(), "aiceo-"));
  const port = await freePort();
  const site = `http://localhost:${port}`;
  const file = join(folder, "articles.db");
  const { command, args, path, env } = await prepare({ folder, port, site, file });
  let log = "";
  const server = spawn(command, args, { cwd: folder, env: { ...process.env, ...env } });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  try {
    for (let i = 0; i < 450 && !(await fetch(site).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100));
    await fetch(site + path, { method: "POST" });
    const db = new DatabaseSync(file, { timeout: 5000 });
    await checkReceiver(site + path, SECRET, (q) => db.prepare(q).all());
    db.close();
    assert.ok(!log.includes(SECRET), "the secret is in the log");
    console.log(`${name} receiver checks passed`);
  } catch (err) {
    console.error(`${name}: ${log.slice(-1500)}`);
    throw err;
  } finally {
    server.kill();
    await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

const has = (command, code) => spawnSync(command, code).status === 0;

if (process.argv[2]) {
  const [url, secret, file] = process.argv.slice(2);
  const db = new DatabaseSync(file, { timeout: 5000 });
  await checkReceiver(url, secret, (q) => db.prepare(q).all());
  console.log(`receiver checks passed: ${url}`);
} else {
  if (has("php", ["-r", 'exit(extension_loaded("pdo_sqlite") ? 0 : 1);'])) {
    await local("PHP", async ({ folder, port, site, file }) => {
      await cp(join(DOCS, "php"), folder, { recursive: true });
      const text = `<?php return ['secret' => '${SECRET}', 'article_url' => '${site}/blog.php?slug=', 'database' => new PDO('sqlite:${file}')];`;
      await writeFile(join(folder, "config.php"), text);
      const db = new DatabaseSync(file);
      db.exec((await readFile(join(folder, "schema.sql"), "utf8")).replace("CHARACTER SET utf8mb4", ""));
      db.close();
      return { command: "php", args: ["-S", `127.0.0.1:${port}`], path: "/receive.php", env: { PHP_CLI_SERVER_WORKERS: "4" } };
    });
  } else console.log("PHP receiver NOT checked: PHP with pdo_sqlite is not installed here");
  const python = ["python3", "python"].find((p) => has(p, ["-c", "import sys; sys.exit(sys.version_info < (3, 9))"]));
  if (python) {
    await local("Python", async ({ folder, port, site, file }) => {
      await cp(join(DOCS, "python"), folder, { recursive: true });
      return { command: python, args: ["plain_server.py"], path: "/api/ai-ceo", env: { AI_CEO_SECRET: SECRET, SITE_URL: site, PORT: String(port), AI_CEO_DATABASE: file, PYTHONDONTWRITEBYTECODE: "1" } };
    });
  } else console.log("Python receiver NOT checked: Python 3.9 or newer is not installed here");
}

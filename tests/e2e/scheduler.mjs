// The scheduler with article publishing, against a development server with no sign-in and a
// local Supabase (never a real one: it creates rows). MODE says what website the server has:
// practice (none), draft or live (BLOG_SITE_URL points at the stand-in this script starts).
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createReceiver } from "../../docs/custom-website/receiver.mjs";
import { fileStore } from "../../docs/custom-website/file-store.mjs";

const { APP_URL, SB_URL, SB_SERVICE, MODE = "practice", BLOG_SITE_SECRET } = process.env;
assert.ok(APP_URL && SB_URL && SB_SERVICE, "set APP_URL, SB_URL and SB_SERVICE");
assert.match(new URL(SB_URL).hostname, /^(127\.0\.0\.1|localhost)$/, "only a local database");

let pass = 0;
const failures = [];
const check = (name, ok, detail = "") => (ok ? pass++ : failures.push(`${name} ${detail}`));
const rows = async (p, init = {}) =>
  (await fetch(`${SB_URL}/rest/v1/${p}`, { ...init, headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}`, "Content-Type": "application/json", Prefer: "return=representation" } })).json();
const insert = async (table, row) => (await rows(table, { method: "POST", body: JSON.stringify(row) }))[0];
const post = (p, body = {}) => fetch(APP_URL + p, { method: "POST", headers: { Origin: APP_URL, "Content-Type": "application/json" }, body: JSON.stringify(body) });

// The stand-in website: the sample receiver we ship, on this computer only.
let sends = 0;
let site;
if (MODE !== "practice") {
  const receive = createReceiver({ secret: BLOG_SITE_SECRET, store: fileStore({ folder: mkdtempSync(path.join(tmpdir(), "site-")), site: "https://site.example" }) });
  site = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    if (JSON.parse(body).action === "save") sends++;
    const out = await receive(new Request("http://127.0.0.1:4545/", { method: req.method, headers: req.headers, body }));
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(await out.text());
  }).listen(4545, "127.0.0.1");
}

for (const p of ["/", "/campaigns", "/api/marketing/intel/monitor"]) {
  const res = await fetch(APP_URL + p, { redirect: "manual" });
  check(`opens without sign-in ${p}`, res.status === 200, res.status);
}
check("another website's page cannot write", (await fetch(`${APP_URL}/api/business/pause`, { method: "POST", headers: { Origin: "https://evil.example" } })).status === 403);

const [biz] = await rows("businesses?select=id,profile&limit=1");
const website = String(biz.profile.website).replace(/\/+$/, "");
await rows(`businesses?id=eq.${biz.id}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
await insert("objectives", { business_id: biz.id, text: "test goal", target_metric: "leads_per_week", target_value: 1, deadline: new Date(Date.now() + 864e5).toISOString() });
const expert = await insert("team_members", { business_id: biz.id, name: "Test reviewer", expert_reviewer: true });
const paragraph = "<p>Clinical teams ask a question and get an answer with the source beside it, so a person can read the source before using the answer in their work.</p>";
const item = await insert("content_items", {
  business_id: biz.id, department: "marketing", kind: "article", channel: "wordpress", title: "Answers with citations",
  body: `<h2>Answers with citations</h2>${paragraph.repeat(3)}<p><a href="${website}/">Rivah</a> and <a href="${website}/contact">get in touch</a>.</p>`,
  status: "draft", scheduled_for: new Date(Date.now() - 60_000).toISOString(),
  seo: { slug: "answers-with-citations", seo_title: "Answers with citations", meta_description: "Answers that show their source.", focus_keyword: "citations" },
});
check("an article can be saved", Boolean(item?.id), JSON.stringify(item));
const state = async () => (await rows(`content_items?id=eq.${item.id}&select=status,scheduled_for`))[0];

const due = await (await post("/api/marketing/schedule/due")).json();
const held = due.waiting?.[0]?.task_id;
check("the due article waits for approval", Boolean(held), JSON.stringify(due).slice(0, 300));
if (held) {
  const approved = await post(`/api/tasks/${held}/approve`, { reviewer_id: expert.id });
  check("approval is accepted", approved.ok, `${approved.status} ${await approved.clone().text()}`);
  let task;
  for (let i = 0; i < 120; i++) {
    [task] = await rows(`tasks?id=eq.${held}&select=status,result`);
    if (["done", "failed"].includes(task.status)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  check("the send finishes", task.status === "done", JSON.stringify(task).slice(0, 300));

  const after = await state();
  if (MODE === "live") check("live: marked published, time cleared", after.status === "published" && after.scheduled_for === null, JSON.stringify(after));
  if (MODE === "draft") check("draft: stays approved, time cleared", after.status === "approved" && after.scheduled_for === null, JSON.stringify(after));
  if (MODE === "practice") check("practice: stays approved, keeps its time", after.status === "approved" && after.scheduled_for !== null, JSON.stringify(after));

  for (let i = 0; i < 2; i++) {
    const again = await (await post("/api/marketing/schedule/due")).json();
    check("the scheduler does not queue it again", again.waiting?.length === 0, JSON.stringify(again).slice(0, 300));
  }
  check("sent to the website once, or not at all in practice", sends === (MODE === "practice" ? 0 : 1), sends);
}

site?.close();
console.log(`scheduler (${MODE}): ${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log("FAIL", f);
process.exit(failures.length ? 1 : 0);

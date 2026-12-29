// The due-post timer and the founder's draft actions, against an in-memory
// database. No network, no model, nothing published.
import assert from "node:assert/strict";
import { register } from "node:module";
import { beforeEach, test } from "node:test";

const root = new URL("../", import.meta.url).href;
const stubs = {
  "@/lib/supabase/server": "export const getSupabase = () => globalThis.fakeDb;",
  "@/lib/agents/department": `
    export const deptWithMcp = async () => ({ dept: {}, mcp: new Map() });
    export const botScopeFor = async (_b, id) => ({ enabled: !globalThis.pausedBots.includes(id) });
    export const actOnChoice = async (task, _b, _d, _m, action, approvalTools) => {
      globalThis.asked.push({ task: task.id, ...action, approvalTools });
      return { status: "needs_approval" };
    };`,
  "@/lib/tools/creative": "export const checkDraftText = async (_b, text) => (text.includes('999') ? ['numbers not found'] : []);",
};
register(
  `data:text/javascript,${encodeURIComponent(`
    const stubs = ${JSON.stringify(stubs)};
    export async function resolve(spec, ctx, next) {
      if (stubs[spec]) return { url: "data:text/javascript," + encodeURIComponent(stubs[spec]), shortCircuit: true };
      if (spec.startsWith("@/")) return next(${JSON.stringify(root)} + spec.slice(2) + ".ts", ctx);
      return next(spec, ctx);
    }`)}`,
);

// Just enough of the Supabase query builder for these paths.
function fakeDb(tables) {
  let nextId = 0;
  const value = (row, column) => column.split(/->>?/).reduce((v, k) => v?.[k], row);
  const from = (name) => {
    const rows = (tables[name] ??= []);
    const filters = [];
    let change, inserted, one;
    const run = () => {
      if (tables.failing === name && !change && !inserted) return { data: null, error: { message: "read failed" } };
      let out = inserted ?? rows.filter((r) => filters.every((f) => f(r)));
      if (change) out.forEach((r) => Object.assign(r, change));
      out = out.map((r) => ({ ...r }));
      return { data: one ? (out[0] ?? null) : out, error: null };
    };
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      not: (c) => (filters.push((r) => !["rejected", "blocked"].includes(value(r, c))), q),
      eq: (c, v) => (filters.push((r) => value(r, c) === v), q),
      is: (c, v) => (filters.push((r) => (value(r, c) ?? null) === v), q),
      in: (c, v) => (filters.push((r) => v.includes(value(r, c))), q),
      insert: (row) => {
        inserted = [{ id: `id-${++nextId}`, created_at: new Date().toISOString(), ...row }];
        rows.push(...inserted);
        return q;
      },
      update: (patch) => ((change = patch), q),
      single: () => ((one = true), q),
      maybeSingle: () => ((one = true), q),
      then: (ok, bad) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return { from };
}

const { queueDuePosts } = await import("../lib/marketing/due.ts");
const { editDraft, saveResult } = await import("../lib/marketing/draft-actions.ts");

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const post = (extra = {}) => ({
  id: "c1", business_id: "b1", kind: "social", channel: "linkedin", title: "Post", body: "Words.", status: "draft",
  scheduled_for: ago(60_000), published_at: null, gate: null, task_id: null, reviewed_by: null, ...extra,
});

let db;
const item = () => db.content_items[0];
beforeEach(() => {
  db = { content_items: [post()], objectives: [{ id: "o1", business_id: "b1", status: "active" }], businesses: [{ id: "b1", profile: {} }], tasks: [], events: [] };
  globalThis.fakeDb = fakeDb(db);
  globalThis.asked = [];
  globalThis.pausedBots = [];
});

const timer = () => queueDuePosts("b1", { auto: true });
// What an approval followed by a failed publish leaves behind.
const failedPublish = () => {
  item().status = "approved";
  db.tasks.forEach((t) => (t.status = "failed"));
};

test("the timer asks for approval once, and forces it", async () => {
  assert.equal((await timer()).waiting.length, 1);
  assert.equal(item().status, "in_review");
  assert.deepEqual(globalThis.asked[0].approvalTools, ["publish_social_post"]);
  assert.equal((await timer()).waiting.length, 0);
  assert.equal(globalThis.asked.length, 1);
});

test("a failed publish is not asked again by the timer", async () => {
  await timer();
  failedPublish();
  for (let i = 0; i < 3; i++) await timer();
  assert.equal(globalThis.asked.length, 1);
  // The button is the founder's own request.
  await queueDuePosts("b1");
  assert.equal(globalThis.asked.length, 2);
  failedPublish();
  await timer();
  assert.equal(globalThis.asked.length, 2);
});

test("a practice run is not asked again, even after an edit, until it gets a new time", async () => {
  await timer();
  item().status = "approved";
  db.events.push({ business_id: "b1", type: "publish_attempt", created_at: new Date().toISOString(), payload: { content_id: "c1", dry_run: true } });
  item().body = "Better words.";
  await timer();
  await queueDuePosts("b1");
  assert.equal(globalThis.asked.length, 1);
});

test("a new time or new words are asked about again", async () => {
  await timer();
  failedPublish();
  item().scheduled_for = ago(30_000);
  await timer();
  failedPublish();
  item().body = "Better words.";
  await timer();
  assert.equal(globalThis.asked.length, 3);
});

test("the timer leaves old posts, hand-posted channels and failed checks alone", async () => {
  db.content_items.splice(0, 1, post({ scheduled_for: ago(4 * 864e5) }), post({ id: "c2", channel: "instagram" }), post({ id: "c3", gate: { passed: false, reasons: ["x"] } }));
  assert.equal((await timer()).waiting.length, 0);
  assert.equal(db.tasks.length, 0);
  assert.equal((await queueDuePosts("b1")).waiting.length, 1);
});

test("a paused bot stops the timer", async () => {
  globalThis.pausedBots = ["scheduler"];
  await timer();
  assert.equal(globalThis.asked.length, 0);
});

test("if the record of past asks can't be read, nothing is asked", async () => {
  db.failing = "events";
  await assert.rejects(timer(), /read failed/);
  assert.equal(globalThis.asked.length, 0);
});

test("an edit goes back to draft, drops the old sign-off and is remembered", async () => {
  Object.assign(item(), { status: "blocked", reviewed_by: "expert", scheduled_for: null });
  assert.deepEqual(await editDraft("b1", "c1", { body: "My words, 999." }), { ok: true, problems: ["numbers not found"] });
  assert.equal(item().status, "draft");
  assert.equal(item().reviewed_by, null);
  assert.equal(item().gate.passed, false);
  assert.deepEqual(db.events.at(-1).payload, { content_id: "c1", channel: "linkedin", before: "Words.", after: "My words, 999." });
});

test("a post waiting for approval can't be edited or marked as posted", async () => {
  await timer();
  assert.equal((await editDraft("b1", "c1", { body: "Changed." })).status, 409);
  assert.equal((await saveResult("b1", "c1", { posted_at: ago(1000), interactions: 1 })).status, 409);
  // The question can still be open while the post reads "draft".
  item().status = "draft";
  db.events.push({ type: "tool_chosen", task_id: db.tasks[0].id, payload: { params: { content_id: "c1" } } });
  db.tasks[0].status = "needs_approval";
  assert.equal((await editDraft("b1", "c1", { body: "Changed." })).status, 409);
  assert.equal(item().body, "Words.");
});

test("approved and published posts are not edited, and a new title alone is saved", async () => {
  for (const status of ["approved", "published"]) {
    item().status = status;
    assert.equal((await editDraft("b1", "c1", { body: "Changed." })).status, 409);
  }
  item().status = "draft";
  assert.equal((await editDraft("b1", "c1", { title: "New title", body: "Words." })).ok, true);
  assert.equal(item().title, "New title");
  assert.equal(db.events.length, 0);
});

test("only an offered opening line can be picked", async () => {
  db.events.push({ business_id: "b1", type: "draft_openings", payload: { content_id: "c1", openings: ["Words.", "Other."] } });
  assert.equal((await editDraft("b1", "c1", { opening: "Injected." })).status, 400);
  assert.equal((await editDraft("b1", "c1", { opening: "Other." })).ok, true);
  assert.equal(item().body, "Other.");
});

test("recording results marks a hand-posted draft published, so the timer never posts it twice", async () => {
  assert.equal((await saveResult("b1", "c1", { interactions: 4 })).status, 400);
  assert.equal((await saveResult("b1", "c1", { posted_at: new Date(Date.now() + 864e5).toISOString(), interactions: 4 })).status, 400);
  assert.equal((await saveResult("b1", "c1", { posted_at: ago(1000), views: 50, interactions: 4 })).ok, true);
  assert.equal(item().status, "published");
  await timer();
  assert.equal(globalThis.asked.length, 0);
});

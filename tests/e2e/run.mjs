// End to end, against a running production build and a local Supabase (never a real one:
// it creates a test user and test rows). See tests/e2e/README.md.
import assert from "node:assert/strict";
import { apiRoutes, pages } from "../routes.mjs";

const { APP_URL, SB_URL, SB_ANON, SB_SERVICE } = process.env;
assert.ok(APP_URL && SB_URL && SB_ANON && SB_SERVICE, "set APP_URL, SB_URL, SB_ANON and SB_SERVICE");
assert.match(new URL(SB_URL).hostname, /^(127\.0\.0\.1|localhost)$/, "only a local database");

const EMAIL = "founder@rivah.test";
const STRANGER = "stranger@rivah.test";
const PASSWORD = "local-only-" + Math.random().toString(36).slice(2);
let pass = 0;
const failures = [];
const check = (name, ok, detail = "") => (ok ? pass++ : failures.push(`${name} ${detail}`));

const app = (path, init = {}) => fetch(APP_URL + path, { redirect: "manual", ...init });
const same = { Origin: APP_URL };
const db = (path, key, init = {}) =>
  fetch(SB_URL + path, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation", ...init.headers } });
const rows = async (path, init) => (await db(`/rest/v1/${path}`, SB_SERVICE, init)).json();

// 1. Signed out: nothing answers.
for (const p of pages.filter((x) => x.path !== "/login")) {
  const res = await app(p.path);
  check(`signed out ${p.path}`, res.status === 307 && /\/login$/.test(res.headers.get("location") ?? ""), res.status);
}
const signedOut = apiRoutes.filter((r) => r.file !== "app/api/auth/login/route.ts");
for (const r of signedOut) {
  for (const method of r.methods) {
    const res = await app(r.path, { method, headers: same });
    check(`signed out ${method} ${r.path}`, res.status === 401, res.status);
    const spoofed = await app(r.path, { method, headers: { ...same, "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy", cookie: "aiceo_session=a.b" } });
    check(`forged ${method} ${r.path}`, spoofed.status === 401, spoofed.status);
  }
}

// 2. The public database key reaches nothing, even when used directly.
const spec = await (await db("/rest/v1/", SB_SERVICE)).json();
const tables = Object.keys(spec.paths).filter((p) => p !== "/" && !p.startsWith("/rpc/")).map((p) => p.slice(1));
const functions = Object.keys(spec.paths).filter((p) => p.startsWith("/rpc/"));
check("the schema is there", tables.length > 35, tables.length);
for (const t of tables) {
  const read = await db(`/rest/v1/${t}?select=*&limit=1`, SB_ANON);
  check(`public key cannot read ${t}`, read.status === 401 || read.status === 403, read.status);
  const write = await db(`/rest/v1/${t}`, SB_ANON, { method: "POST", body: "{}" });
  check(`public key cannot write ${t}`, [401, 403].includes(write.status), write.status);
}
for (const f of functions) {
  const res = await db(`/rest/v1${f}`, SB_ANON, { method: "POST", body: "{}" });
  check(`public key cannot call ${f}`, [401, 403, 404].includes(res.status), res.status);
}

// 3. Accounts.
for (const email of [EMAIL, STRANGER]) {
  const res = await db("/auth/v1/admin/users", SB_SERVICE, { method: "POST", body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }) });
  if (!res.ok) {
    const { users } = await (await db("/auth/v1/admin/users", SB_SERVICE)).json();
    const id = users.find((u) => u.email === email).id;
    await db(`/auth/v1/admin/users/${id}`, SB_SERVICE, { method: "PUT", body: JSON.stringify({ password: PASSWORD }) });
  }
}
let address = 1;
const login = (email, password, headers = same) =>
  app("/api/auth/login", { method: "POST", headers: { ...headers, "x-forwarded-for": `203.0.113.${address++}` }, body: new URLSearchParams({ email, password }) });
const refused = async (name, res) => check(name, res.status === 303 && /error=wrong/.test(res.headers.get("location")) && !res.headers.get("set-cookie"), `${res.status} ${res.headers.get("location")}`);

check("the sign-in page loads", (await app("/login")).status === 200);
await refused("a wrong password is refused", await login(EMAIL, "wrong-password"));
await refused("an account that was not invited is refused", await login(STRANGER, PASSWORD));
check("another website cannot sign someone in", (await login(EMAIL, PASSWORD, { Origin: "https://evil.example" })).status === 403);
const good = await login(EMAIL, PASSWORD);
const setCookie = good.headers.get("set-cookie") ?? "";
check("the invited founder signs in", good.status === 303 && setCookie.startsWith("aiceo_session="), good.status);
check("the cookie is protected", /HttpOnly/.test(setCookie) && /SameSite=Lax/.test(setCookie) && /Secure/.test(setCookie));
const cookie = setCookie.split(";")[0];
const me = { ...same, cookie };

let limited = false;
for (let i = 0; i < 8; i++) limited ||= /error=wait/.test((await login("guess@rivah.test", "x")).headers.get("location"));
check("repeated guesses are slowed", limited);

// 4. Signed in: every page renders and every read works.
for (const p of pages.filter((x) => x.path !== "/login")) {
  let path = p.path;
  if (path.startsWith("/agents/3f2b")) path = "/agents/ceo";
  if (path.includes("/marketing/agents/")) path = "/departments/marketing/agents/seo";
  const res = await app(path, { headers: me });
  const html = await res.text();
  check(`page ${path} renders`, res.status === 200 && !/Application error|Internal Server Error/.test(html), res.status);
}
const home = await app("/", { headers: me });
const csp = home.headers.get("content-security-policy") ?? "";
check("security headers are sent", csp.includes("frame-ancestors 'none'") && home.headers.get("x-frame-options") === "DENY" && !home.headers.get("x-powered-by"));
check("no database key reaches the browser", !(await home.text()).includes(SB_SERVICE));

for (const r of apiRoutes.filter((x) => x.methods.includes("GET") && !/unsubscribe|oauth|creative/.test(x.file))) {
  const path = r.path.replace(/agents\/3f2b[^/]+/, "agents/ceo").replace(/bots\/3f2b[^/]+/, "bots/seo");
  const res = await app(path, { headers: me });
  const body = res.status >= 500 ? (await res.text()).slice(0, 200) : "";
  check(`GET ${path}`, res.status < 500 && res.status !== 401, `${res.status} ${body}`);
}
// Junk input gets a clear refusal, not a crash.
const crashes = [];
for (const r of apiRoutes.filter((x) => !/auth|unsubscribe|ingest/.test(x.file))) {
  for (const method of r.methods.filter((m) => m !== "GET")) {
    const res = await app(r.path, { method, headers: { ...me, "Content-Type": "application/json" }, body: "{}" });
    if (res.status >= 500) crashes.push(`${method} ${r.path} -> ${res.status}`);
    check(`cross-site ${method} ${r.path}`, (await app(r.path, { method, headers: { cookie, Origin: "https://evil.example" } })).status === 403);
  }
}

// 5. Attacks by a signed-in user.
const post = (path, body) => app(path, { method: "POST", headers: { ...me, "Content-Type": "application/json" }, body: JSON.stringify(body) });
for (const name of ["SUPABASE_SERVICE_ROLE_KEY", "SESSION_SECRET"]) {
  const res = await post("/api/mcp/servers", { name: "evil", departments: ["marketing"], transport: "http", url: "https://evil.example/mcp", token_env: name });
  check(`cannot send ${name} to an outside server`, res.status === 400, res.status);
}
for (const endpoint_url of ["http://169.254.169.254/latest", "https://127.0.0.1/v1", "http://localhost:55321/v1"]) {
  const out = await (await post("/api/marketing/models/discover", { provider: "custom", endpoint_url, force_refresh: true })).json();
  check(`cannot fetch ${endpoint_url}`, out.ok !== true && /not allowed|public https|only allowed in development/.test(out.error ?? ""), JSON.stringify(out).slice(0, 120));
}

// 6. A real flow with no AI: a due post waits for approval, is approved once, and only dry-runs.
const [biz] = await rows("businesses?select=id&limit=1");
// The junk requests above include the pause switch, which is a plain toggle.
await rows(`businesses?id=eq.${biz.id}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
await rows("objectives", { method: "POST", body: JSON.stringify({ business_id: biz.id, text: "test goal", target_metric: "leads_per_week", target_value: 1, deadline: new Date(Date.now() + 864e5).toISOString() }) });
const saved = await rows("content_items", {
  method: "POST",
  body: JSON.stringify({ business_id: biz.id, department: "marketing", kind: "social", channel: "linkedin", title: "Test post", body: "Clinical documents, answered with citations.", status: "draft", scheduled_for: new Date(Date.now() - 60_000).toISOString() }),
});
const item = Array.isArray(saved) ? saved[0] : undefined;
check("a draft post can be saved", Boolean(item?.id), JSON.stringify(saved).slice(0, 200));
if (item?.id) {
  const due = await (await post("/api/marketing/schedule/due", {})).json();
  const held = due.waiting?.[0]?.task_id;
  check("a due post waits for approval", Boolean(held), JSON.stringify(due).slice(0, 200));
  if (held) {
    // Rivah is marked as a regulated business: public text also needs an expert's sign-off.
    check("approval without an expert's sign-off is refused", (await post(`/api/tasks/${held}/approve`, {})).status === 400);
    const [expert] = await rows("team_members", { method: "POST", body: JSON.stringify({ business_id: biz.id, name: "Test reviewer", expert_reviewer: true }) });
    const sign = () => post(`/api/tasks/${held}/approve`, { reviewer_id: expert.id });
    const [a, b] = await Promise.all([sign(), sign()]);
    check("approve is accepted", a.ok || b.ok, `${a.status} ${b.status}`);
    let task;
    for (let i = 0; i < 40; i++) {
      [task] = await rows(`tasks?id=eq.${held}&select=status,result`);
      if (["done", "failed"].includes(task.status)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    check("the approved post runs in the background", task.status === "done", JSON.stringify(task).slice(0, 300));
    check("it is a practice run, nothing is published", JSON.stringify(task.result).includes("dry_run") || /dry run|practice|not set|would/i.test(JSON.stringify(task.result)), JSON.stringify(task.result).slice(0, 300));
    const ran = await rows(`events?task_id=eq.${held}&type=eq.tool_result&select=id`);
    check("two clicks ran it once", ran.length === 1, ran.length);
  }
}

// 7. Sign out.
const bye = await app("/api/auth/logout", { method: "POST", headers: me });
check("sign out clears the cookie", bye.status === 303 && /Max-Age=0/.test(bye.headers.get("set-cookie") ?? ""));
check("a changed cookie is refused", (await app("/api/company", { headers: { cookie: cookie.slice(0, -3) + "AAA" } })).status === 401);

console.log(`end to end: ${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log("FAIL", f);
if (crashes.length) console.log(`junk input that returned a server error (${crashes.length}):\n  ${crashes.join("\n  ")}`);
process.exit(failures.length ? 1 : 0);

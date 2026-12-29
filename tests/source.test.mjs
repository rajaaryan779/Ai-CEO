// Rules the code itself must keep.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { read, root, sources } from "./routes.mjs";

const clientFiles = sources.filter((f) => /^\s*["']use client["']/.test(read(f)));
test("finds the browser components", () => assert.ok(clientFiles.length > 10));
for (const file of clientFiles) {
  test(`${file}: the browser code has no database access or server secrets`, () => {
    const s = read(file);
    assert.doesNotMatch(s, /@\/lib\/supabase\//);
    assert.doesNotMatch(s, /from ["']@supabase\/supabase-js["']/);
    assert.doesNotMatch(s, /SUPABASE_[A-Z_]*KEY|SESSION_SECRET|JOBS_SECRET/);
  });
}

test("only the sign-in route, and a development copy, use the public database key", () => {
  const users = sources.filter((f) => read(f).includes("process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY"));
  assert.deepEqual(users, ["app/api/auth/login/route.ts", "lib/supabase/server.ts"]);
  assert.match(read("lib/supabase/server.ts"), /NODE_ENV === "development" \? process\.env\.NEXT_PUBLIC_SUPABASE_ANON_KEY : undefined/);
});

const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n")
  .filter((f) => f && !f.startsWith("graphify-out/") && !f.startsWith("tests/") && f !== "package-lock.json" && /\.(ts|tsx|mts|mjs|js|json|md|sql|toml|example|css)$/.test(f));
const SECRETS = /sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{10,}|sb_secret_[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{36}|AIza[0-9A-Za-z_-]{35}/;
test("no API keys are committed", () => {
  const found = tracked.filter((f) => existsSync(path.join(root, f)) && SECRETS.test(read(f)));
  assert.deepEqual(found, []);
});
test("no env file is committed", () => {
  const env = execFileSync("git", ["ls-files", ".env*"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  assert.deepEqual(env.filter((f) => f !== ".env.example"), []);
});
test(".env.example carries names only", () => {
  for (const line of read(".env.example").split(/\r?\n/)) if (/^[A-Z_]+=/.test(line)) assert.match(line, /^[A-Z_]+=$/);
});
test("the Vercel-only workflow package is gone", () => {
  assert.ok(!JSON.parse(read("package.json")).dependencies.workflow);
  for (const f of sources) assert.doesNotMatch(read(f), /from ["']workflow(\/|["'])/, f);
});

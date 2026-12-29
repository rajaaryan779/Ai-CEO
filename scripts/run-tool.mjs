// Runs one marketing tool against live sources and your real database, without the web app.
//   node scripts/run-tool.mjs <tool> '<json params>' [--data]
//   node scripts/run-tool.mjs --batch calls.json   where calls.json is [["tool", {params}], ...]
// Results are saved exactly as when an agent runs the tool. Public (publishing) tools are refused.
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./ts-alias-hook.mjs", import.meta.url);
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
}

const args = process.argv.slice(2);
const showData = args.includes("--data");
const calls =
  args[0] === "--batch" ? JSON.parse(readFileSync(args[1], "utf8")) : [[args[0], JSON.parse(args[1]?.startsWith("{") ? args[1] : "{}")]];

const { REGISTRY } = await import("../lib/agents/registry.ts");
const tools = REGISTRY.marketing.tools;
for (const [tool] of calls) {
  if (!tools[tool]) {
    console.error(`unknown tool "${tool ?? ""}". Tools: ${Object.keys(tools).join(", ")}`);
    process.exit(2);
  }
  if (tools[tool].public) {
    console.error(`${tool} publishes outside the company: run it through the app, where the approval gate applies.`);
    process.exit(2);
  }
}
const { getSupabase } = await import("../lib/supabase/server.ts");
const { data: business } = await getSupabase().from("businesses").select("id").order("created_at").limit(1).single();

let failed = 0;
async function run([tool, params]) {
  const started = Date.now();
  const secs = () => `${((Date.now() - started) / 1000).toFixed(1)}s`;
  try {
    const r = await tools[tool].run(params ?? {}, { businessId: business.id, taskId: "" });
    console.log(`PASS ${tool} ${secs()}\n  ${r.summary}`);
    if (showData) console.log(JSON.stringify(r.data, null, 1).slice(0, 6000));
  } catch (err) {
    failed++;
    console.log(`FAIL ${tool} ${secs()}\n  ${err.message}`);
  }
}
// Three at a time: each tool already paces its own requests per site.
const queue = [...calls];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await run(queue.shift()); }));
console.log(`${calls.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

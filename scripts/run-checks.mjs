// Runs every lib/**/*.check.mjs script and reports the ones that fail.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const checks = readdirSync("lib", { recursive: true }).filter((f) => String(f).endsWith(".check.mjs")).sort();
const failed = checks.filter((f) => spawnSync(process.execPath, [path.join("lib", String(f))], { stdio: "inherit" }).status !== 0);
console.log(`${checks.length - failed.length}/${checks.length} check scripts passed`);
if (failed.length) {
  console.error(`failed: ${failed.join(", ")}`);
  process.exit(1);
}

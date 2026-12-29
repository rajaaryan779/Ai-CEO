// Reads the app's real routes and pages from disk, so a new one is tested automatically.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "..");
export const read = (rel) => readFileSync(path.join(root, rel), "utf8");
const list = (dir) => readdirSync(path.join(root, dir), { recursive: true }).map((f) => `${dir}/${String(f).replaceAll("\\", "/")}`);

export const sampleUrl = (rel) =>
  rel.replace(/^app/, "").replace(/\/(route|page)\.tsx?$/, "").replace(/\[[^\]]+\]/g, "3f2b8c1e-0000-4000-8000-000000000000") || "/";

export const apiRoutes = list("app/api").filter((f) => /\/route\.tsx?$/.test(f)).sort().map((file) => {
  const source = read(file);
  const methods = [...source.matchAll(/^export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/gm)].map((m) => m[1]);
  return { file, source, methods, path: sampleUrl(file) };
});

export const pages = list("app").filter((f) => /\/page\.tsx$/.test(f)).sort().map((file) => ({ file, source: read(file), path: sampleUrl(file) }));

export const sources = ["app", "components", "lib", "workflows", "netlify"].flatMap(list).filter((f) => /\.(ts|tsx|mts)$/.test(f));

// Node module hook so plain `node` can load the app's TypeScript: resolves the
// "@/..." alias and extensionless imports the way tsconfig/Next does.
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isFile = (p) => existsSync(p) && statSync(p).isFile();

export async function resolve(specifier, context, next) {
  let base = null;
  if (specifier.startsWith("@/")) base = path.join(root, specifier.slice(2));
  else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:") && !context.parentURL.includes("node_modules")) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (base) {
    const hit = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find(isFile);
    if (hit) return next(pathToFileURL(hit).href, context);
  }
  return next(specifier, context);
}

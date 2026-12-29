// Runs local-store against a throwaway cwd so the real .local-data is never touched.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(process.env.TEMP_CHECK_DIR ?? os.tmpdir(), "local-store-"));
process.chdir(dir);
const store = await import("./local-store.ts");
const file = path.join(dir, ".local-data", "agent-store.json");

// Missing file reads as empty; writes create it atomically (no temp file left behind).
assert.equal(store.getLocalSecret("b", "intel"), null);
store.setLocalSecret("b", "intel", { provider: "nvidia", api_key_masked: "m", api_key_secret: "s", endpoint_url: null, updated_at: "t" });
assert.equal(store.getLocalSecret("b", "intel").api_key_secret, "s");
assert.deepEqual(fs.readdirSync(path.dirname(file)), ["agent-store.json"]);

store.patchLocalSecretMeta("b", "intel", { model_id: "nvidia/nemotron" });
assert.equal(store.getLocalSecret("b", "intel").model_id, "nvidia/nemotron");

// A corrupt file throws instead of being treated as empty and overwritten.
fs.writeFileSync(file, '{"secrets": {"b::intel": ');
assert.throws(() => store.getLocalSecret("b", "intel"), /not valid JSON/);
assert.throws(() => store.appendLocalMessage("b", "intel", { id: "1", role: "user", content: "x", created_at: "t" }), /not valid JSON/);
assert.equal(fs.readFileSync(file, "utf8"), '{"secrets": {"b::intel": ');

process.chdir(os.tmpdir());
fs.rmSync(dir, { recursive: true, force: true });
console.log("local-store.check: ok");

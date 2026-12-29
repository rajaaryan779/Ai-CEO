import assert from "node:assert/strict";
import {
  buildDiscoveryHeaders,
  buildDiscoveryUrls,
  mergeModels,
  parseModelsPayload,
  validateEndpointUrl,
} from "./model-discovery.ts";

// 1. URL validation
assert.equal(validateEndpointUrl("https://api.example.com/v1/").url, "https://api.example.com/v1");
assert.equal(validateEndpointUrl("ftp://bad.example.com").ok, false);
assert.equal(validateEndpointUrl("not a url").ok, false);

// 2. Discovery URL construction
assert.deepEqual(buildDiscoveryUrls("anthropic", "https://api.anthropic.com", "sk-ant-123"), [
  "https://api.anthropic.com/v1/models",
]);
assert.deepEqual(buildDiscoveryUrls("custom", "https://my-llm.example.com", "sk-123"), [
  "https://my-llm.example.com/v1/models",
  "https://my-llm.example.com/models",
]);
assert.deepEqual(buildDiscoveryUrls("custom", "https://my-llm.example.com/v1", "sk-123"), [
  "https://my-llm.example.com/v1/models",
]);
assert.deepEqual(
  buildDiscoveryUrls("custom", "https://integrate.api.nvidia.com/v1/chat/completions", "nvapi-123"),
  ["https://integrate.api.nvidia.com/v1/models"],
);
assert.deepEqual(buildDiscoveryUrls("nvidia", "https://integrate.api.nvidia.com/v1", "nvapi-123"), [
  "https://integrate.api.nvidia.com/v1/models",
]);
assert.deepEqual(buildDiscoveryUrls("deepseek", "https://api.deepseek.com", "sk-ds-123"), [
  "https://api.deepseek.com/v1/models",
]);
assert.equal(
  buildDiscoveryUrls("gemini", "https://generativelanguage.googleapis.com", "AIza123")[0],
  "https://generativelanguage.googleapis.com/v1beta/models?key=AIza123",
);

// 3. Headers
const anthHeaders = buildDiscoveryHeaders("anthropic", "sk-ant-1");
assert.equal(anthHeaders["x-api-key"], "sk-ant-1");
assert.equal(anthHeaders["anthropic-version"], "2023-06-01");

const customHeaders = buildDiscoveryHeaders("custom", "tok", { "X-Custom": "abc" });
assert.equal(customHeaders.Authorization, "Bearer tok");
assert.equal(customHeaders["X-Custom"], "abc");

// 4. Payload parsing across providers
const openAiModels = parseModelsPayload("openai", {
  data: [{ id: "gpt-4o" }, { id: "gpt-4.1" }, { id: "gpt-4o" }],
});
assert.deepEqual(
  openAiModels.map((m) => m.id),
  ["gpt-4o", "gpt-4.1"],
);

const geminiModels = parseModelsPayload("gemini", {
  models: [{ name: "models/gemini-2.5-pro", displayName: "Gemini 2.5 Pro", inputTokenLimit: 1000000 }],
});
assert.deepEqual(geminiModels, [{ id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", context_window: 1000000 }]);

const customModels = parseModelsPayload("custom", [{ id: "llama3.3:70b" }]);
assert.deepEqual(customModels, [{ id: "llama3.3:70b", label: "llama3.3:70b" }]);

// NVIDIA: a known chat model leads the alphabetical list, but only when NVIDIA still serves it.
const m = (id) => ({ id, label: id });
assert.deepEqual(mergeModels("nvidia", [m("a/old"), m("n/chat")], [m("n/chat"), m("x/retired")]).map((x) => x.id), ["n/chat", "a/old"]);
assert.deepEqual(mergeModels("openai", [m("b")], [m("a")]).map((x) => x.id), ["b", "a"]);

console.log("model-discovery checks passed!");

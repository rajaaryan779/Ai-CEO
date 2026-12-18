import assert from "node:assert/strict";
import { chatEndpointFor, normalizeSecretLookupKey } from "./llm-endpoints.ts";

assert.equal(normalizeSecretLookupKey("marketing:seo"), "seo");
assert.equal(normalizeSecretLookupKey("ceo"), "ceo");
assert.equal(normalizeSecretLookupKey("marketing"), "marketing");

assert.equal(
  chatEndpointFor("nvidia", "https://integrate.api.nvidia.com/v1"),
  "https://integrate.api.nvidia.com/v1/chat/completions",
);
assert.equal(
  chatEndpointFor("nvidia", "https://integrate.api.nvidia.com/v1/chat/completions"),
  "https://integrate.api.nvidia.com/v1/chat/completions",
);
assert.equal(chatEndpointFor("deepseek", null), "https://api.deepseek.com/chat/completions");
assert.equal(chatEndpointFor("anthropic", null), "https://api.anthropic.com/v1/messages");
assert.equal(chatEndpointFor("custom", "https://my-llm.example.com"), "https://my-llm.example.com/v1/chat/completions");

console.log("llm-adapter checks passed!");

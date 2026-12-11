import assert from "node:assert/strict";
import {
  buildAnthropicRequestBody,
  buildGeminiRequestBody,
  buildOpenAiCompatRequestBody,
  emptyUsage,
  mergeStreamUsage,
} from "./prompt-cache.ts";

const payload = {
  staticSystem: "You are Intelligence Bot.",
  dynamicContext: "Compacted memory: User prefers concise bullet points.",
  messages: [
    { role: "user", content: "t1" },
    { role: "assistant", content: "r1" },
    { role: "user", content: "t2" },
    { role: "assistant", content: "r2" },
    { role: "user", content: "t3" },
  ],
};

// 1. Anthropic cache_control breakpoints
const anth = buildAnthropicRequestBody({ model: "claude-sonnet-4-6", payload, stream: true });
assert.deepEqual(anth.system[0], {
  type: "text",
  text: "You are Intelligence Bot.",
  cache_control: { type: "ephemeral" },
});
assert.equal(anth.system[1].text, "Compacted memory: User prefers concise bullet points.");
assert.equal("cache_control" in anth.system[1], false);
assert.ok(Array.isArray(anth.messages[3].content));

// 2. OpenAI-compatible byte-identical prefix + stream_options
const nv = buildOpenAiCompatRequestBody({ provider: "nvidia", model: "nemotron", payload, stream: true });
assert.equal(nv.messages[0].role, "system");
assert.equal(nv.messages[0].content, "You are Intelligence Bot.");
assert.deepEqual(nv.stream_options, { include_usage: true });

// 3. Gemini multi-turn + systemInstruction
const gem = buildGeminiRequestBody(payload);
assert.equal(gem.systemInstruction.parts[0].text, "You are Intelligence Bot.");
assert.equal(gem.contents[0].role, "user");
assert.equal(gem.contents[1].role, "model");

// 4. Usage extraction across providers
let uAnth = emptyUsage("claude-sonnet-4-6");
uAnth = mergeStreamUsage("anthropic", "claude-sonnet-4-6", uAnth, {
  type: "message_start",
  message: { usage: { input_tokens: 100, cache_creation_input_tokens: 500, cache_read_input_tokens: 1200 } },
});
uAnth = mergeStreamUsage("anthropic", "claude-sonnet-4-6", uAnth, {
  type: "message_delta",
  usage: { output_tokens: 45 },
});
assert.equal(uAnth.cache_write_tokens, 500);
assert.equal(uAnth.cache_read_tokens, 1200);
assert.equal(uAnth.output_tokens, 45);
assert.equal(uAnth.total_tokens, 1845);

const uDeep = mergeStreamUsage("deepseek", "deepseek-chat", emptyUsage("deepseek-chat"), {
  usage: { prompt_tokens: 900, completion_tokens: 60, prompt_cache_hit_tokens: 750 },
});
assert.equal(uDeep.cache_read_tokens, 750);
assert.equal(uDeep.total_tokens, 960);

const uGem = mergeStreamUsage("gemini", "gemini-2.5-flash", emptyUsage("gemini-2.5-flash"), {
  usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: 80, cachedContentTokenCount: 1100 },
});
assert.equal(uGem.cache_read_tokens, 1100);
assert.equal(uGem.total_tokens, 1580);

console.log("prompt-cache checks passed!");

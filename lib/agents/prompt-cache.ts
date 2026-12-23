// Pure TypeScript prompt caching payload builders and usage extractors.
// Zero `@/` imports so it runs directly in Node *.check.mjs tests and Next.js runtime.

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type PromptPayload = {
  /** Byte-identical static prefix (agent role, rules, static company brief). */
  staticSystem: string;
  /** Session-scoped / dynamic context (compacted summary, live KPIs, docs). */
  dynamicContext?: string;
  /** Ordered conversation turns ending with the latest user message. */
  messages: ChatTurn[];
};

export type CacheTokenUsage = {
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
  total_tokens: number;
};

export function emptyUsage(model: string | null): CacheTokenUsage {
  return {
    model,
    input_tokens: 0,
    output_tokens: 0,
    cache_write_tokens: 0,
    cache_read_tokens: 0,
    total_tokens: 0,
  };
}

export function buildAnthropicRequestBody(opts: {
  model: string;
  payload: PromptPayload;
  stream: boolean;
  maxTokens?: number;
}) {
  const systemBlocks: Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }> = [
    {
      type: "text",
      text: opts.payload.staticSystem,
      cache_control: { type: "ephemeral" },
    },
  ];
  if (opts.payload.dynamicContext?.trim()) {
    systemBlocks.push({
      type: "text",
      text: opts.payload.dynamicContext.trim(),
    });
  }

  const turns = opts.payload.messages.map((m, idx, arr) => {
    // Place a second cache breakpoint on the penultimate turn when history >= 4 turns
    if (arr.length >= 4 && idx === arr.length - 2) {
      return {
        role: m.role,
        content: [{ type: "text" as const, text: m.content, cache_control: { type: "ephemeral" as const } }],
      };
    }
    return { role: m.role, content: m.content };
  });

  return {
    model: opts.model,
    max_tokens: opts.maxTokens ?? 2048,
    ...(opts.stream ? { stream: true } : {}),
    system: systemBlocks,
    messages: turns,
  };
}

export function buildOpenAiCompatRequestBody(opts: {
  provider: string;
  model: string;
  payload: PromptPayload;
  stream: boolean;
  includeUsage?: boolean;
}) {
  const useOpenRouterAnthropicCache =
    opts.provider === "openrouter" &&
    (opts.model.startsWith("anthropic/") || opts.model.startsWith("google/gemini"));

  const messages: Array<{ role: "system" | "user" | "assistant"; content: unknown }> = [
    {
      role: "system",
      content: useOpenRouterAnthropicCache
        ? [{ type: "text", text: opts.payload.staticSystem, cache_control: { type: "ephemeral" } }]
        : opts.payload.staticSystem,
    },
  ];

  if (opts.payload.dynamicContext?.trim()) {
    messages.push({
      role: "system",
      content: opts.payload.dynamicContext.trim(),
    });
  }

  for (const turn of opts.payload.messages) {
    messages.push({ role: turn.role, content: turn.content });
  }

  return {
    model: opts.model,
    messages,
    ...(opts.stream
      ? {
          stream: true,
          ...(opts.includeUsage !== false ? { stream_options: { include_usage: true } } : {}),
        }
      : {}),
  };
}

export function buildGeminiRequestBody(payload: PromptPayload) {
  const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];

  if (payload.dynamicContext?.trim()) {
    contents.push({ role: "user", parts: [{ text: payload.dynamicContext.trim() }] });
    contents.push({ role: "model", parts: [{ text: "Understood. I will apply this prior session memory." }] });
  }

  for (const turn of payload.messages) {
    contents.push({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.content }],
    });
  }

  return {
    systemInstruction: { parts: [{ text: payload.staticSystem }] },
    contents,
  };
}

export function mergeStreamUsage(
  provider: string,
  model: string,
  prev: CacheTokenUsage,
  chunkJson: unknown,
): CacheTokenUsage {
  if (!chunkJson || typeof chunkJson !== "object") return prev;
  const obj = chunkJson as Record<string, unknown>;

  if (provider === "gemini") {
    const meta = obj.usageMetadata as Record<string, unknown> | undefined;
    if (!meta) return prev;
    const input = Number(meta.promptTokenCount ?? 0) || 0;
    const output = Number(meta.candidatesTokenCount ?? 0) || 0;
    const cached = Number(meta.cachedContentTokenCount ?? 0) || 0;
    return {
      model,
      input_tokens: input,
      output_tokens: output,
      cache_write_tokens: 0,
      cache_read_tokens: cached,
      total_tokens: input + output,
    };
  }

  if (provider === "anthropic") {
    if (obj.type === "message_start" && obj.message && typeof obj.message === "object") {
      const msg = obj.message as { usage?: Record<string, unknown> };
      const u = msg.usage;
      if (!u) return prev;
      const input = Number(u.input_tokens ?? 0) || 0;
      const cacheWrite = Number(u.cache_creation_input_tokens ?? 0) || 0;
      const cacheRead = Number(u.cache_read_input_tokens ?? 0) || 0;
      const output = Number(u.output_tokens ?? prev.output_tokens) || 0;
      return {
        model,
        input_tokens: input,
        output_tokens: output,
        cache_write_tokens: cacheWrite,
        cache_read_tokens: cacheRead,
        total_tokens: input + output + cacheWrite + cacheRead,
      };
    }
    if (obj.type === "message_delta" && obj.usage && typeof obj.usage === "object") {
      const u = obj.usage as Record<string, unknown>;
      const output = Number(u.output_tokens ?? prev.output_tokens) || 0;
      return {
        ...prev,
        output_tokens: output,
        total_tokens: prev.input_tokens + output + prev.cache_write_tokens + prev.cache_read_tokens,
      };
    }
    // Non-streaming Anthropic JSON
    if (obj.usage && typeof obj.usage === "object") {
      const u = obj.usage as Record<string, unknown>;
      const input = Number(u.input_tokens ?? 0) || 0;
      const output = Number(u.output_tokens ?? 0) || 0;
      const cacheWrite = Number(u.cache_creation_input_tokens ?? 0) || 0;
      const cacheRead = Number(u.cache_read_input_tokens ?? 0) || 0;
      return {
        model,
        input_tokens: input,
        output_tokens: output,
        cache_write_tokens: cacheWrite,
        cache_read_tokens: cacheRead,
        total_tokens: input + output + cacheWrite + cacheRead,
      };
    }
    return prev;
  }

  // OpenAI-compatible (openai, nvidia, deepseek, openrouter, custom)
  const u = obj.usage as Record<string, unknown> | undefined;
  if (!u) return prev;
  const input = Number(u.prompt_tokens ?? 0) || 0;
  const output = Number(u.completion_tokens ?? 0) || 0;
  const details = u.prompt_tokens_details as Record<string, unknown> | undefined;
  const cacheRead =
    Number(u.prompt_cache_hit_tokens ?? details?.cached_tokens ?? 0) || 0;
  return {
    model,
    input_tokens: input,
    output_tokens: output,
    cache_write_tokens: 0,
    cache_read_tokens: cacheRead,
    total_tokens: input + output,
  };
}

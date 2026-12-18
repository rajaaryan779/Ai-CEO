# Prompt Caching & Automatic Session Rotation Implementation Plan

> **For agentic workers:** Implement task-by-task with unit checks (`*.check.mjs`) and `npx tsc --noEmit`.

**Goal:** Enable provider-level **Prompt Caching** (Anthropic, OpenAI, NVIDIA NIM, DeepSeek, OpenRouter, Gemini) with accurate `cache_read_tokens` / `cache_write_tokens` tracking, and **Automatic Session Rotation with Zero Context Loss** (distilling long sessions into a chained structured summary + last 4 verbatim turns when `estimated_tokens >= 12_000` or `turn_count >= 24`).

**Architecture:**
1. **`lib/agents/llm-adapter.ts`**: Refactor to accept `PromptPayload` (`staticSystem`, `dynamicContext`, `messages`) so `staticSystem` stays byte-identical across all turns & rotations for maximum cache hits. Add `cache_control: { type: "ephemeral" }` for Anthropic/OpenRouter-Anthropic, `stream_options: { include_usage: true }` for OpenAI-compatible streams, and extract `cache_read_tokens` / `cache_write_tokens` in both streaming & non-streaming paths.
2. **`lib/agents/session.ts` + `local-store.ts` + `20261212000000_agent_chat_sessions.sql`**: Track `agent_chat_sessions` (`session_number`, `parent_session_id`, `status`, `turn_count`, `estimated_tokens`, `compacted_summary`). Automatically rotate & distill when limits are hit, with a deterministic extractive fallback if LLM summarization is unavailable.
3. **`app/api/agents/[agentKey]/chat/route.ts` & `components/agent-chat-panel.tsx`**: Integrate pre-turn/post-turn session rotation into chat, pass structured `PromptPayload` + `session_id`, log cache token usage into `events` (`llm_call`), and display active session number + token/cache stats in the chat header.

---

### Task 1: DB Migration & Local Store Session Support
- Create `supabase/migrations/20261212000000_agent_chat_sessions.sql` (`agent_chat_sessions` + `agent_messages.session_id`).
- Extend `lib/agents/local-store.ts` with `LocalChatSession` (`getLocalActiveSession`, `createLocalSession`, `updateLocalSession`, `getLocalSessionMessages`).

### Task 2: Multi-Provider Prompt Caching & Cache Token Extraction
- Update `lib/agents/llm-adapter.ts`:
  - Add `ChatTurn` and `PromptPayload` (`staticSystem`, `dynamicContext`, `messages`).
  - Anthropic: `system: [{ type: "text", text: staticSystem, cache_control: { type: "ephemeral" } }, ...]` + `message_start`/`message_delta` cache token extraction.
  - OpenAI / NVIDIA / DeepSeek / OpenRouter: `stream_options: { include_usage: true }` + `prompt_tokens_details.cached_tokens` / `prompt_cache_hit_tokens` extraction + stable prefix ordering.
  - Gemini: `systemInstruction` + multi-turn `contents` + `cachedContentTokenCount` extraction.
- Add `lib/agents/prompt-cache.check.mjs` verifying payload builders & usage extraction across all providers.

### Task 3: Automatic Session Rotation & Chained Compaction (`lib/agents/session.ts`)
- Implement `estimateTokens`, `shouldRotateSession`, `formatCompactedMemory`, `extractiveFallbackSummary`, `getOrCreateActiveSession`, `buildSessionPrompt`, `recordSessionTurn`, and `rotateSession` (supporting both Supabase and `local-store.ts` fallback seamlessly).
- Add `lib/agents/session.check.mjs` verifying threshold triggers, chained summary preservation, and extractive fallback.

### Task 4: Wire Into `/api/agents/[agentKey]/chat` & `AgentChatPanel` UI
- Update `app/api/agents/[agentKey]/chat/route.ts` (`GET` returns `activeSession` metadata; `POST` checks pre-turn rotation, builds `PromptPayload`, streams with `streamTextForAgent`, records `turn_count` / `estimated_tokens` / `cache_read_tokens`, and triggers post-turn rotation when limits are hit).
- Update `components/agent-chat-panel.tsx` to display a subtle session badge (`Session #N · X/12k tok · Compacts automatically`).
- Run all `*.check.mjs` tests, `npx tsc --noEmit`, live SSE test, and commit.

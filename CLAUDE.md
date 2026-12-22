# CLAUDE.md

See [`AGENTS.md`](AGENTS.md) for the complete project architecture, directory map, conventions, and verification commands.

## Quick Orientation for Claude

- **Knowledge Graph**: Read `graphify-out/GRAPH_REPORT.md` first, and use `graphify query "<question>"` / `graphify explain "<symbol>"` before broad file searches. Run `graphify update .` after code changes.
- **Next.js 16**: Check `node_modules/next/dist/docs/` for breaking changes before writing Next.js App Router / route handler code (see `AGENTS.md`).
- **Runtime Note**: At runtime, Ai-CEO's own agents invoke `claude -p --output-format json` via `lib/agents/claude-cli.ts`, unless an agent has its own API key, in which case `lib/agents/llm-adapter.ts` (`generateJsonForAgent`) calls that provider directly. Keep prompt/schema changes in `lib/agents/` compatible with Zod parsing in both paths.
- **Subsystem docs**: knowledge RAG / graph / CAG ([`docs/knowledge-rag.md`](docs/knowledge-rag.md), [`docs/knowledge-ui.md`](docs/knowledge-ui.md)) and the Intelligence Bot + web search ([`docs/intelligence-bot.md`](docs/intelligence-bot.md)). SEO bot: [`docs/seo-bot.md`](docs/seo-bot.md). Read these before changing `lib/knowledge/`, `lib/intelligence/`, `lib/seo/` or `lib/tools/{intelligence*,seo}.ts`.
- **Migrations**: new `supabase/migrations/*.sql` files are applied by hand in the Supabase SQL editor; until then the affected features fall back (e.g. knowledge search to full-text) or fail with a message naming the migration.
- **Checks**: Run `npm run lint`, `npm run build`, and relevant `node lib/**/*.check.mjs` scripts after edits.

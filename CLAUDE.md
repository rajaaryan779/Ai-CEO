# CLAUDE.md

See [`AGENTS.md`](AGENTS.md) for the complete project architecture, directory map, conventions, and verification commands.

## Quick Orientation for Claude

- **Knowledge Graph**: Read `graphify-out/GRAPH_REPORT.md` first, and use `graphify query "<question>"` / `graphify explain "<symbol>"` before broad file searches. Run `graphify update .` after code changes.
- **Next.js 16**: Check `node_modules/next/dist/docs/` for breaking changes before writing Next.js App Router / route handler code (see `AGENTS.md`).
- **Runtime Note**: At runtime, Ai-CEO's own agents invoke `claude -p --output-format json` via `lib/agents/claude-cli.ts`. Keep prompt/schema changes in `lib/agents/` compatible with Zod parsing in `generateJson`.
- **Checks**: Run `npm run lint`, `npm run build`, and relevant `node lib/**/*.check.mjs` scripts after edits.

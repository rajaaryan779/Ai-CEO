# GEMINI.md

See [`AGENTS.md`](AGENTS.md) for the complete project architecture, directory map, conventions, and verification commands.

## Quick Orientation for Gemini / Antigravity

- **Knowledge Graph (Graphify)**: `graphify-out/graph.json` and `graphify-out/GRAPH_REPORT.md` are maintained in this repo. Always consult `graphify-out/GRAPH_REPORT.md` or run `graphify query "<question>"` before broad directory scans, and run `graphify update .` after code changes.
- **Next.js 16**: Read `node_modules/next/dist/docs/` before editing App Router pages or API routes (see `AGENTS.md`).
- **Design & Product**: Follow [`PRODUCT.md`](PRODUCT.md) and [`DESIGN.md`](DESIGN.md) (Ember dark theme, founder-first approvals, data-backed numbers only).
- **Subsystem docs**: knowledge RAG / graph / CAG ([`docs/knowledge-rag.md`](docs/knowledge-rag.md), [`docs/knowledge-ui.md`](docs/knowledge-ui.md)) and the Intelligence Bot + web search ([`docs/intelligence-bot.md`](docs/intelligence-bot.md)). Read these before changing `lib/knowledge/`, `lib/intelligence/` or `lib/tools/intelligence*.ts`.
- **CEO loop**: goal → plan → department tasks → reports → CEO review (`lib/agents/ceo.ts`, `ceo-review.ts`, `ceo-loop.ts`, `ceo-context.ts`; order of runs in `workflows/task-run.ts`). See [`CLAUDE.md`](CLAUDE.md) for the short overview, traps and current status.
- **Migrations**: new `supabase/migrations/*.sql` files are applied by hand in the Supabase SQL editor; until then the affected features fall back (e.g. knowledge search to full-text) or fail with a message naming the migration.
- **Checks**: Run `npm run lint`, `npm run build`, and relevant `node lib/**/*.check.mjs` scripts to verify changes.

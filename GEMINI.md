# GEMINI.md

See [`AGENTS.md`](AGENTS.md) for the complete project architecture, directory map, conventions, and verification commands.

## Quick Orientation for Gemini / Antigravity

- **Knowledge Graph (Graphify)**: `graphify-out/graph.json` and `graphify-out/GRAPH_REPORT.md` are maintained in this repo. Always consult `graphify-out/GRAPH_REPORT.md` or run `graphify query "<question>"` before broad directory scans, and run `graphify update .` after code changes.
- **Next.js 16**: Read `node_modules/next/dist/docs/` before editing App Router pages or API routes (see `AGENTS.md`).
- **Design & Product**: Follow [`PRODUCT.md`](PRODUCT.md) and [`DESIGN.md`](DESIGN.md) (Ember dark theme, founder-first approvals, data-backed numbers only).
- **Checks**: Run `npm run lint`, `npm run build`, and relevant `node lib/**/*.check.mjs` scripts to verify changes.

# CLAUDE.md

Loaded at the start of every session. This page is the short version; the full architecture guide is imported here:

@AGENTS.md

## What this project is

Ai-CEO is a console where a founder runs a company with AI agents (seeded with OyeLabs, `oyelabs.com`). The founder gives the **CEO** a goal and the CEO runs the loop:

```
founder's goal -> CEO plans -> tasks to Marketing / Sales / a person
      ^                                    |
      |                         each task runs through the policy check
      |                                    |
  asks founder  <-  CEO reviews  <-  every result, done or failed, is reported back
                        |
                        +-> goal met, or 1-3 more tasks (at most 3 rounds on its own)
```

- **CEO**: plans and reviews, never acts directly. Its page is `/agents/ceo`.
- **CFO, COO, Chief of Staff**: advise with reports, no tools. Work given to them becomes a CEO plan.
- **Marketing**: six bots. all have tools. The CEO can give `analytics` work only once a Meta Ads account is connected.
- **Sales**: contacts, lead scoring, deals, outreach drafts.
- **Human**: tasks only a person can do.

## Where to make common changes

| To change | Start in |
|---|---|
| A department or its tools | `lib/agents/registry.ts`, then `lib/tools/` |
| How the CEO plans | `lib/agents/ceo.ts` |
| How the CEO reviews and closes goals | `lib/agents/ceo-review.ts`; the rules are in `lib/agents/ceo-loop.ts` |
| What the CEO knows about the company | `lib/agents/ceo-context.ts` |
| The order tasks and reviews run in | `workflows/task-run.ts`, started through `lib/jobs/` |
| Sign-in | `lib/auth/`, `proxy.ts` ([`docs/security.md`](docs/security.md)) |
| The CEO's page | `app/agents/[id]/page.tsx`, `components/ceo-*.tsx` |
| Agent chat | `lib/agents/chat.ts`, `app/api/agents/[agentKey]/chat/route.ts` |
| AI providers, keys and models | `lib/agents/llm-adapter.ts`, `lib/marketing/model-discovery.ts` |
| Approvals, spend caps, publish rules | `lib/policy/` |
| Marketing bots | `lib/marketing/bots.ts`, `lib/marketing/skills/` |

Read the matching doc before changing these: `lib/knowledge/` ([`docs/knowledge-rag.md`](docs/knowledge-rag.md), [`docs/knowledge-ui.md`](docs/knowledge-ui.md)), `lib/intelligence/` ([`docs/intelligence-bot.md`](docs/intelligence-bot.md)), `lib/seo/` ([`docs/seo-bot.md`](docs/seo-bot.md)). Before writing Next.js code, check `node_modules/next/dist/docs/`: version 16 differs from what you know.

## How to work here

1. **Find code with the graph first**: `graphify-out/GRAPH_REPORT.md`, then `graphify query "<question>"` or `graphify explain "<symbol>"`.
2. **Run the app**: `npm run dev`, or the `ai-ceo-dev` entry in `.claude/launch.json`. It serves http://localhost:3000, on this computer only, and asks you to sign in when the sign-in settings below are set.
3. **Check after edits**: `npx tsc --noEmit`, `npm run lint`, `npm test` (or the nearby `node lib/**/*.check.mjs` scripts), then `npm run build`.
4. **Then run** `graphify update .` and update this file or `AGENTS.md` if what they say has changed.

## Traps

- **Sign-in** turns on with `SESSION_SECRET` and `ALLOWED_EMAILS` in `.env.local`; a build or hosted app always needs both, and `npm run dev` without either has no sign-in. It also needs an account with that email in Supabase Authentication. New pages call `requirePageSession()`; new route handlers are exported as `guarded(handler)`.
- **`20261227000000_lock_down.sql`** stops the public database key from reading anything. Code from before the sign-in merge (branch `Sriram`) stops working once it is applied, so everyone must have this code and `SUPABASE_SERVICE_ROLE_KEY` first.
- **Restarting the server** ends any agent work that is running; that task stays `running`.
- **API-key calls count towards the daily spend cap** (set in the app; $5 when unset) at estimated prices (`lib/agents/pricing.ts`), even on a free key.
- **An agent's model**: its own saved key if it has one, otherwise the `claude` CLI login on this computer. Agent calls must go through `generateJsonForAgent` / `generateTextForAgent` with `resolveAgentModelConfig`; calling `claude-cli.ts` directly ignores the agent's key.
- **Prompts and schemas** in `lib/agents/` must parse with Zod on both paths, provider API and CLI.
- **NVIDIA retires models without notice**: an agent then fails with "does not offer the AI model". Pick another on its page with Test Key, and update the default in `llm-adapter.ts` and `model-discovery.ts`.
- **An agent does one action per task.** Skill files and tool descriptions must not say "do X before Y", or it stops at X.
- **Numbers in public text must be in an active claim** (`claims_library`). A blocked draft is edited on the Drafts page (`app/api/marketing/drafts/[id]`), which sends it back through the gate.
- **"Failed to authenticate"** from agents means the CLI login expired: the user runs `claude` in a terminal and signs in.
- **Migrations are applied by hand** in the Supabase SQL editor. Until then the feature falls back or fails with a message naming the migration.
- **The database is live, hosted data.** `events` and `decisions` are append-only, so test rows there cannot be removed. It also holds old tasks from departments that no longer exist (Engineering, Legal and others); filter by `DEPARTMENT_IDS`.
- **Agents act for real** when a goal is submitted: they spend model credit and can use connected accounts. Ask before running one.
- **Never select a whole `tasks.result`** in a list query. It can hold a full report; use `result->>summary` and `result->>reason`.
- **This computer is slow** (slow F drive, little free memory). A page's first load can take minutes, and editing files while the dev server is up triggers long recompiles. Run the type check, lint and build one at a time.
- **Secrets** live in `.env.local`, `.local-data/` and the `bot_secrets` table. Never print or commit them.

## Status (2026-12-29, update when it changes)

- Tested end to end in the app with real models: a goal using Marketing and Sales (planned, run, corrected, closed as met), CEO chat, posts, carousels, articles, scheduling, approval, practice publishing, the sample Meta Ads report, the CFO review and pausing.
- Keys saved: CEO, SEO Bot and Intelligence Bot (all NVIDIA). Sales, the executives and the other Marketing bots still need a key or the CLI login.
- No KPI data and no outside tools (MCP) are connected yet.
- Sending a newsletter stops until the Company page has a postal address, `UNSUBSCRIBE_SECRET` is set and there are subscribers.
- Not tried yet: a goal with a target number, and publishing to a real WordPress site, custom website, LinkedIn or Meta account.
- The company profile is still nearly empty (the name is "My Business"), and agents copy that name into what they write.

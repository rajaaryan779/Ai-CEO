# Ai-CEO

An AI operating team with two departments, Marketing and Sales: give it a
business objective, a CEO agent turns it into tasks, the department agents act on them through a
policy engine and report back, and the CEO reviews the results until the goal is
met. A live dashboard shows the whole loop — plan, act, report, review, learn.

Built against [`STEVE_PLAN.md`](STEVE_PLAN.md), which has the full
architecture, data model, and week-by-week plan. This README is the
"how do I run it" version. Department specs: [`docs/departments/`](docs/departments/).
Subsystems: [`docs/knowledge-rag.md`](docs/knowledge-rag.md) (RAG + knowledge
graph), [`docs/knowledge-ui.md`](docs/knowledge-ui.md) (knowledge base UI),
[`docs/intelligence-bot.md`](docs/intelligence-bot.md) (Marketing's research bot
and web search), [`docs/seo-bot.md`](docs/seo-bot.md) (Marketing's SEO bot).
Architecture map for coding agents: [`AGENTS.md`](AGENTS.md).

## How it works, in one paragraph

A human submits an objective ("grow MRR 20% in 30 days"). The CEO agent reads
the current KPIs and past lessons, and plans 1–5 concrete tasks across two
departments (Marketing and Sales), both
defined in one registry file, `lib/agents/registry.ts`. Each task runs
automatically: the department agent picks a tool call, the policy engine
allows/denies/pauses it for approval, the tool executes (Marketing's SEO tools write real articles and refresh plans with Claude; the other drafts are templates; publishing runs as a dry run until connectors are set up), the
world model nudges the KPI the task predicted it would move, and the result
is scored against that prediction to (sometimes) distill a lesson. Every
finished or failed task is reported to the CEO. When a goal has no open tasks
left, the CEO reads the results, says what is lagging, and closes the goal,
sends out 1–3 more tasks (at most 3 rounds on its own) or asks the founder. A
goal with a target number closes only when real, not simulated, data reaches
it. Everything is logged to an append-only event log and streamed to the dashboard live.

## Stack

- Next.js 16 (App Router, Turbopack) + shadcn/ui + Tailwind v4
- Supabase (Postgres + Realtime), run locally via the Supabase CLI + Docker
- Agents powered by the **Claude Code CLI's headless mode** (`claude -p`) —
  not a separate API key or billing account. See
  [`lib/agents/claude-cli.ts`](lib/agents/claude-cli.ts) for why and the
  tradeoff (each call takes 30–80s; see Known limitations below). An agent
  can instead use its own API key (Anthropic, OpenAI-compatible or Gemini),
  routed by [`lib/agents/llm-adapter.ts`](lib/agents/llm-adapter.ts); keys are
  saved in Supabase or, as a fallback, in `.local-data/agent-store.json`. A
  provider that is briefly overloaded is retried for about a minute.
- Local knowledge RAG: `@huggingface/transformers` embeddings (bge-small,
  384-d, downloaded once into `.local-data/models`), pgvector, and a
  LightRAG-style knowledge graph — see [`docs/knowledge-rag.md`](docs/knowledge-rag.md).

## Running it locally

Prerequisites: Node.js, Docker Desktop running, the
[Supabase CLI](https://supabase.com/docs/guides/cli), and the
[Claude Code CLI](https://claude.com/claude-code) logged in (`claude` on your
`PATH`).

```bash
npm install
npx supabase start      # first run: spins up local Postgres/Realtime/Auth in Docker
npx supabase db reset   # applies the schema + seeds one demo business
npm run dev
```

Open http://localhost:3000 (or whatever port it picks if 3000 is busy).
The local Supabase runs on ports 553xx; create `.env.local` with
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (from
`npx supabase status`) and `SUPABASE_SERVICE_ROLE_KEY`.

Using a hosted Supabase project instead: point those three variables at it and
run each file in `supabase/migrations/` (in name order) in the SQL editor. New
migrations are applied the same way, by hand; the newest (`20261219*`) add
lesson scoping, outcome columns and proposed claims.

Optional web search for the Intelligence Bot: set `SEARXNG_URL`,
`SEARXNG_PYTHON` and `SEARXNG_LAUNCHER` and `instrumentation.ts` starts a local
SearXNG with the app (`SEARXNG_AUTOSTART=0` turns that off). `SERPER_API_KEY`,
`BRAVE_SEARCH_API_KEY`, `TAVILY_API_KEY`, `OPENSERP_BASE_URL` and
`REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET` add more sources; with none set it
falls back to keyless engines. Details in [`docs/intelligence-bot.md`](docs/intelligence-bot.md).

`npx supabase db reset` is also how you get back to a clean demo state at any
point — it wipes all tasks/events/lessons and reseeds the one business
(Rivah, from its public website and LinkedIn page) with no sample KPIs or leads: add real ones on the Data and Pipeline pages.

## Project layout

```
app/                 Next.js pages and API routes
components/           Dashboard UI (shadcn-based) + client components
                       (knowledge/ = knowledge base, marketing/ = Marketing office)
lib/agents/           claude-cli.ts (LLM wrapper), llm-adapter.ts (per-agent
                       models), ceo.ts (plans), ceo-review.ts (reviews),
                       ceo-context.ts (what the CEO knows), department.ts,
                       evaluator.ts,
                       schemas.ts (Zod action/plan schemas)
lib/tools/             Tool implementations (marketing, sales, intelligence)
lib/intelligence/      Crawler, web search chain, competitor/keyword/pricing/
                       news/community/hiring research for the Intelligence Bot
lib/knowledge/         Extract, chunk, embed, knowledge graph, hybrid retrieval, CAG
lib/marketing/         Marketing bots, skills and workspace
lib/policy/            check.ts (allow/deny/require_approval), budget.ts (cost cap)
lib/world/             simulate.ts (the MVP KPI simulator)
workflows/             Durable workflows (task runs, campaigns, executives, ...)
supabase/migrations/   Schema migrations + seed.sql
.local-data/           Git-ignored runtime data (local keys, model cache, deliverables)
```

## What's real vs. mocked

- **Real**: the CEO's planning, every department agent's tool-choice
  reasoning, the policy engine, the approvals flow, the realtime dashboard,
  the cost tracking/daily cap, the Intelligence Bot's web research and the
  local knowledge base (RAG + graph), and Marketing's SEO tools (`draft_seo_article` and `plan_seo_refresh`
  write with Claude; social, newsletter, press and community drafts are
  templates).
- **Mocked or dry run**: publishing and sending (LinkedIn, newsletters and
  WordPress run as a dry run until their keys are set), and discounts don't touch a real CRM — see `lib/tools/*.ts`. KPI movement is a
  simulator (`lib/world/simulate.ts`) that nudges each metric by a noisy
  fraction of the CEO's own prediction, not a real measurement.

## Known limitations

- **Latency/cost**: each agent decision is a fresh `claude -p` session
  (~30–80s, real token cost against your Claude account). A 4-task objective
  takes a few minutes end to end. There's a $5/day cost cap
  (`lib/policy/budget.ts`) that stops new planning/task runs once hit.
- **Single business**: one seeded business and no roles; everyone on the
  sign-in list has full rights. See [`docs/security.md`](docs/security.md) and
  [`docs/hosting-netlify.md`](docs/hosting-netlify.md).
- **Lessons are heuristic, not LLM-distilled**: to avoid doubling the LLM
  calls per task, a lesson's text is templated from the prediction-vs-actual
  score rather than written by a second agent call (see
  `lib/agents/evaluator.ts`).

## Dashboard

- **KPI cards** — current value + 7-day delta for MRR, signups/day, churn,
  open tickets, NPS.
- **Objectives** — submit a new one, watch the CEO plan and auto-run it.
- **Task board** — live status per task, with Run (queued) and
  Approve/Reject (needs_approval) actions.
- **Live feed** — the full event log (tool choices, policy decisions, KPI
  simulations, outcomes, lessons).
- **Lessons** — what the system has learned, with confidence.
- **Pause all agents** — the kill switch (top right): stops new planning and
  task execution immediately; already-queued tasks just wait.
- **Company** (`/company`) — the startup's core facts (product, customers,
  pricing, cash and burn, brand voice, red lines). Every agent reads them.
- **CEO** (`/agents/ceo`) — give it a goal, see which department has which task,
  what each one reported and where the company is lagging. When the CEO needs
  you, answer it in the box on that goal; "Review now" asks it to look again.
  The page also holds its model and API key, every connected agent, chat and
  the company database. Work given to the CFO, COO or Chief of Staff goes
  through the CEO, who picks the department.
- **Executive team** (`/agents`) — CFO (money), COO (operations) and Chief of
  Staff (your daily brief) review the whole company on demand and write
  reports with findings and recommendations. Numbers come from computed facts,
  not the model. The latest brief shows on the Overview.
- **Knowledge** (`/knowledge`) — the company's documents (policies, how-tos,
  pricing, playbooks, brand guide), uploaded as PDF, Word, HTML, Markdown,
  text, CSV or JSON. Each is chunked, embedded locally and added to a
  knowledge graph; the CEO, every department and agent chat get a cached
  knowledge pack plus hybrid (full-text + vector + graph) search hits in their
  prompt, limited to the scopes they may read (company, department, agent).
  The same knowledge base appears on the Overview Database tab, Marketing's
  "Database & RAG" tab and each agent's Documents tab. See
  [`docs/knowledge-rag.md`](docs/knowledge-rag.md) and
  [`docs/knowledge-ui.md`](docs/knowledge-ui.md). "Distill lessons" makes one
  model call that turns recent prediction-vs-result outcomes into written
  lessons agents prefer over the templated ones.
- **Team** (`/team`) — the people who supervise departments and take the work
  agents can't do (signing, paying, hiring decisions, calls). The CEO can
  assign a task to a named person (agent `human`); the founder can assign one
  directly; people mark tasks done or "can't do". Supervisors show on the
  Agents page and on held approvals. Set `NOTIFY_WEBHOOK_URL` (a Slack, Discord
  or Zapier webhook) to alert people about new tasks, approvals, expiries and
  the daily brief.
- **Rules** (`/rules`) — the governance engine: hard rules (block or needs
  approval, for everyone, one department or one tool, optionally only above a
  dollar amount), a daily model-spend cap plus optional per-agent budgets, and
  how long an approval may wait before the held action is cancelled (a durable
  timer). Red lines from the Company page are shown as soft guidance.
- **Needs your approval** (Overview) — every action a policy rule held, with
  what the agent wants to do, why, and which rule stopped it.
- **Decisions** tab (Overview) — the CEO's reasoning and rejected alternatives
  for each plan, plus your approvals, rejections and accepted recommendations.
- **Data** (`/data`) — feeds real KPI numbers in by hand, by CSV upload, or
  from any tool through `POST /api/ingest/kpis`. That link needs
  `INGEST_TOKEN` set in `.env.local` (any long random string) and an
  `Authorization: Bearer <token>` header. Every data point records its
  source, so real numbers stay distinct from simulated ones.
- **Connections** (`/connections`) — plug in any MCP server and give its tools
  to Marketing, Sales or both. Three ways to connect: a web address with no
  login or an API key (the key's env var name only, value in `.env.local`);
  a web address with **OAuth sign-in** (press Sign in, log in on the app's own
  page; works for hosted servers such as Notion, HubSpot or Linear); or a local
  command (stdio, development only). OAuth logins live in `mcp_oauth`, which
  only the server can read, so it needs `SUPABASE_SERVICE_ROLE_KEY` in
  `.env.local`. Every tool needs approval per use until you mark it Allowed.
- **Marketing department** (`/departments/marketing`) — Marketing runs as six
  bots (Intelligence, SEO / GEO / AEO, Content & Creative, Planner &
  Scheduler, Social & CMS Publisher, Meta Ads & Analytics), each with its own page (`/departments/marketing/agents/<bot>`),
  settings, model and API key. Tabs: Employee Room, Employees & Hierarchy,
  Planner & Scheduler, Database & RAG, Connectors, Department Settings,
  Collab & Feedback.
- **Intelligence Bot** (Marketing) — researches competitors, keywords,
  pricing, site changes, news, community and hiring signals from live web
  search and crawling, saves its findings to the Marketing knowledge base and
  writes downloadable reports. See [`docs/intelligence-bot.md`](docs/intelligence-bot.md).
- **SEO** (Marketing) — search is the main lead source to grow. `draft_seo_article`
  writes a buying-intent article for a keyword with an SEO title, meta
  description and slug; code strips unsafe HTML and always ends it with a call
  to action to the product page and a discovery call. `plan_seo_refresh` reads
  a page on the company website and writes a refresh plan. `publish_article`
  sends an approved article to WordPress (`WORDPRESS_URL`, `WORDPRESS_USER`,
  `WORDPRESS_APP_PASSWORD`; an Application Password from the user's profile) as
  a draft, or live with `WORDPRESS_POST_STATUS=publish`; at most 2 new posts a
  day. The WordPress user needs the Editor role. Other websites (Next.js,
  Node.js, PHP, Laravel, Python) use `BLOG_SITE_URL` and `BLOG_SITE_SECRET` with a small receiver,
  see [`docs/custom-website`](docs/custom-website/README.md).
  `check_sent_articles` finds drafts that have since gone live. Without the
  settings it is a practice run, and approved articles can be copied from the
  Campaigns page to any other site. Track
  organic clicks and organic leads on the Data page.

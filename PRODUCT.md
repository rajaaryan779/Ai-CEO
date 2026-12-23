# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A non-technical startup founder who checks in a few times a day. Their job in the app: approve or reject what agents want to do, read today's brief, see whether the numbers are moving, and set goals. (Confirmed 24 Nov 2026.)

## Product Purpose

Ai-CEO is an AI operating team for a startup: an AI CEO plans goals into tasks, two department agents (Marketing and Sales) do the work, and executives (CFO, COO, Chief of Staff) review it. Success: the founder spends minutes, not hours, keeping the company on track, and trusts what the agents did.

## Positioning

Agents act only inside hard limits enforced in code (rules, budgets, approvals, kill switch), and every number shown comes from data, never from the model.

## Operating Context

Pages: Overview (brief, approvals inbox, task board, live feed, decision log, documents, media, knowledge database), Company (profile), Knowledge (documents with RAG search and knowledge graph, lessons), Agents (executives and departments, each agent with chat and its own documents), Campaigns, Pipeline (sales), Team (people and human tasks), Rules (governance), Data (KPI intake), Connections (MCP servers), Marketing department (bot office, planner, Database & RAG, connectors, settings). Live updates through Supabase realtime. Daily model spend cap shown to the founder.

## Capabilities and Constraints

Next.js 16 App Router, React 19, Tailwind v4, shadcn/base-ui components, lucide icons. TypeScript only. The business is Rivah (seeded from its public website and LinkedIn page); the UI must stay business-agnostic.

## Brand Commitments

Product name: **Ai-CEO** (renamed from Steveboard, 24 Nov 2026). The founder first chose a bright theme ("Prism"), then switched to "Ember": a dark SaaS console in red and black (see DESIGN.md).

## Evidence on Hand

Rivah's public facts (its website and LinkedIn page, read 6 Dec 2026) are seeded as real, including which features are available and which are in development. There are no real KPIs, customers or certifications yet; do not invent any.

## Product Principles

1. The founder's decisions come first: anything waiting on them is the most visible thing on screen.
2. Show where a number came from (simulated, manual, CSV, webhook) and when.
3. Plain words over jargon.
4. Calm under load: dark and focused, never noisy.

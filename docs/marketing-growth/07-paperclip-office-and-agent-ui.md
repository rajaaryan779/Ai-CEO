# 07 — Paperclip Visual Office, Org Hierarchy & Standalone Agent Workspace UI Blueprint

> **Status:** Research & Extraction Specification; part of the target UI is now built differently (see §0). Last checked against code: 2026-12-11.  
> **Inspected Source:** `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron`  
> **Target Repository:** `f:\Ai-CEO` (Next.js 16.4 App Router, React 19, Tailwind CSS v4, `motion`, `@base-ui/react`, Supabase)

---

## 0. What Ai-CEO Built (2026-12-11)

Ai-CEO did not port the Paperclip components below one-to-one. What exists:

| Planned here | Built instead | Where |
|---|---|---|
| Standalone department workspace | `/departments/marketing` (full-screen, `data-standalone`), opened from the Marketing node of `OrgMap`. Tabs: Employee Room, Employees & Hierarchy, Planner & Scheduler, Database & RAG, Connectors, Department Settings, Collab & Feedback | `app/departments/marketing/page.tsx`, `components/marketing/workspace-shell.tsx`, `lib/marketing/workspace.ts` |
| `DepartmentOfficeCanvas` with bot desks | **Employee Room**: a pixel-art office canvas (sprites, pathfinding, desk state machine), so Ai-CEO does use the "bots at desks" style that Paperclip does not | `components/marketing/office-room.tsx`, `components/marketing/pixel-office/*` |
| Per-bot live status | `deriveBotStatus` in `lib/marketing/bots.ts` gives `working`, `awaiting`, `queued`, `idle` or `paused` from task status (matched on the bot's tool names/id in the task description) and the bot's enabled flag; computed in code | `lib/marketing/bots.ts`, `lib/marketing/workspace.ts` |
| Click-on-bot behaviour | Clicking a bot opens its own window (`window.open`) at `/departments/marketing/agents/[botId]` (CEO → `/agents/ceo`, Marketing Head → `/agents/marketing`). The bot page has tabs Workspace & Chat, Documents, Media, plus settings sections (identity, adapter/model/per-agent key, instructions, run policy, credit cap, tool permissions, live runs) | `app/departments/marketing/agents/[botId]/page.tsx`, `components/marketing/agent-detail-page.tsx` |
| `BotInspectorDrawer` | `BotSettingsDrawer` slide-over in the workspace (settings, not a live-events inspector) | `components/marketing/bot-settings-drawer.tsx` |
| Pan/zoom `OrgHierarchyCanvas` | **Employees & Hierarchy** tab: a static tree (Human Supervisor + AI CEO → "Marketing Lead" → bots, each linking to its bot page); no pan/zoom | `components/marketing/org-hierarchy.tsx` |
| Bot-to-bot trace | **Collab & Feedback** tab shows the `marketing_handoffs` trace | `components/marketing/collab-loop.tsx` |
| `sub_agent_id` on tasks (§5.1) | `tasks.bot_id` (plus `priority`, `delegated_by`) | `supabase/migrations/20261211000000_agent_chat_and_task_priority.sql` |

Still not built: `components/agent-status-capsule.tsx`, `components/agent-capsule.tsx`, `components/bot-inspector-drawer.tsx`, `components/org-hierarchy-canvas.tsx`, the `.hb-pulse` / `.hb-blink` / `.agent-cap-*` CSS, the `List | Hierarchy` toggle on `/agents`, and the 64px collapsible rail in `SiteHeader`. `MarketingOffice` (`components/marketing-office.tsx`) is still rendered on `/agents/marketing`; `components/marketing/three-office.tsx` exists but nothing renders it.

---

## 1. Executive Overview & Key Findings

### 1.1 What Paperclip (`ultron`) Actually Implements
Direct inspection of `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\ui\src` reveals that Paperclip does **not** use a pixel-art or isometric "bots sitting at desks" 2D game canvas. Instead, Paperclip achieves a tactile, spatial "live office" experience through **four composable UI systems**:

1. **Live Agent Presence & Motion Motifs:**
   - **`AgentCapsule`** (`ui/src/components/AgentCapsule.tsx`) — Paperclip's signature *"the capsule is the agent"* 3-state animated pill (`slot` → `configured` → `online`) using stacked CSS/SVG layers, `motion/react` `pathLength` perimeter drawing, rising gradient liquid (`agent-cap-rise`), and breathing status rings (`agent-cap-online` / `agent-cap-online-blue`).
   - **`AgentStatusCapsule`** (`ui/src/components/StatusBadge.tsx`) — an `8×16px` vertical heartbeat pill (`hb-pulse` for `running`, `hb-blink` for `error`) driven by a single `--sc` CSS custom property and `color-mix()`.
2. **Live Agent Run Workspace (`ActiveAgentsPanel` & `DashboardLive`):**
   - `ui/src/components/ActiveAgentsPanel.tsx` + `ui/src/pages/DashboardLive.tsx` render a responsive grid of live `AgentRunCard`s, each showing a pulsing blue liveness dot, agent identity, live `RunChatSurface` transcript stream, linked issue/task badge, recovery chip, and click-through to `/agents/:agentId/runs/:runId`.
3. **Interactive Pan/Zoom Org Hierarchy (`OrgChart` & `Agents` Org Tree):**
   - `ui/src/pages/OrgChart.tsx` renders a spatial 2D canvas with recursive `subtreeWidth` / `layoutTree` positioning, orthogonal SVG connector paths, HTML `<Card data-org-card>` nodes, mouse drag-to-pan, wheel zoom-toward-cursor, touch pinch-to-zoom, and fit-to-screen controls.
   - `ui/src/pages/Agents.tsx` (`OrgTreeNode`) and `ui/src/pages/Org.tsx` provide a collapsible list-tree view with `24px` depth indentation and left-border hierarchy rails.
4. **Clutter-Free Standalone Workspace Layout (`SidebarShell` & `SecondarySidebar`):**
   - `ui/src/components/Layout.tsx`, `ui/src/components/SidebarShell.tsx`, and `ui/src/context/SidebarContext.tsx` implement a `64px` collapsed icon rail (`SIDEBAR_RAIL_WIDTH = 64`), hover-peek flyout (`(hover: hover) and (pointer: fine)`), and automatic rail collapse (`forceCollapsed` / `routeRequestsCollapsed`) when entering focused or secondary-sidebar workspaces.

### 1.2 Industry Benchmarks & Best Practices (2025–2026)
- **Motion Accessibility (WCAG 2.1 SC 2.3.3 & `prefers-reduced-motion`):** Both CSS (`@media (prefers-reduced-motion: reduce)`) and JS (`useReducedMotion()` from `motion/react` or `window.matchMedia`) are required so SVG `pathLength` animations, CSS keyframes, and pulsing indicators degrade cleanly to static states without removing semantic color/status feedback ([W3C WCAG 2.1](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html), [Josh W. Comeau](https://www.joshwcomeau.com/react/prefers-reduced-motion/)).
- **Cross-Tab Polling Deduplication (Web Locks + `BroadcastChannel`):** Multiplying `refetchInterval` across open browser tabs scales backend load linearly (`N` tabs = `N×` requests). Paperclip's `useSharedPollingQuery` (`ui/src/hooks/useSharedPolling.ts`) elects a single leader tab to poll hot endpoints (e.g., 15s live runs) and broadcasts cache updates to follower tabs—matching 2025–2026 TanStack Query + `BroadcastChannel` + `navigator.locks` best practices ([TanStack Query Broadcast](https://tanstack.com/query/latest/docs/framework/react/plugins/broadcastQueryClient)).

---

## 2. Target Architecture & End-to-End Pipeline

Paperclip's UI patterns map onto Ai-CEO's existing Next.js 16 App Router + Supabase Realtime + `REGISTRY` architecture without introducing Vite, `react-router-dom`, or `@tanstack/react-query` (Ai-CEO uses Server Components + `RealtimeRefresher` + Supabase Realtime subscriptions).

```mermaid
flowchart LR
    subgraph Data["Ai-CEO Data & Policy Layer"]
        REG["REGISTRY (lib/agents/registry.ts)"]
        ROST["ROSTER (lib/agents/roster.ts)"]
        DB["Supabase Postgres (tasks, events, content_items, policies)"]
        RT["RealtimeRefresher (Supabase Realtime)"]
        POL["Policy Engine & Publish Gate (lib/policy/check.ts)"]
    end

    subgraph UI["Adapted Paperclip UI Layer (Ember Theme)"]
        RAIL["Collapsible Sidebar Rail (64px / 240px)"]
        ORG["OrgHierarchyCanvas (Pan/Zoom SVG + Cards)"]
        OFF["DepartmentOfficeCanvas (Bots + Status Capsules + Live Desk Cards)"]
        DRAWER["BotInspectorDrawer (Slide-over: Tools, Live Events, Drafts)"]
    end

    REG --> ROST
    ROST --> ORG
    DB --> ORG
    DB --> OFF
    RT --> OFF
    ORG -->|"Click Department"| OFF
    OFF -->|"Click Bot / Desk"| DRAWER
    DRAWER -->|"Trigger / Approve Draft"| POL
    POL --> DB
```

---

## 3. Detailed Reverse-Engineering of Paperclip UI

### 3.1 Visual Office, Agent Presence & Status Animations

| Component / File | Mechanism | Key Implementation Details |
|---|---|---|
| `ui/src/components/AgentCapsule.tsx` | 3-state animated pill (`slot`, `configured`, `online`) | Proportion `1:≥2` (`sm`: 24×60, `md`: 34×84, `lg`: 46×116). Stacked layers cross-fade via `.agent-cap-layer` (`opacity 0.5s ease`). Optional `strokeDraw` uses `<motion.rect>` with `animate={{ pathLength: drawn ? 1 : 0 }}` (`0.9s`, cubic-bezier `[0.16, 1, 0.3, 1]`). `online` state renders rising gradient liquid (`linear-gradient(to bottom, var(--agent-Na), var(--agent-Nb))` + `agent-cap-rise` keyframes) and `.agent-cap-online` breathing `box-shadow`. |
| `ui/src/components/StatusBadge.tsx` | `AgentStatusCapsule` & `AgentStatusBadge` | `AgentStatusCapsule` renders an `8×16px` vertical pill (`h-4 w-2 rounded-(--rad-4)`) with `.status-fill` (`background-color: var(--sc)`). `running` adds `.hb-pulse` (`opacity: 0.4→1`, `scale: 0.85→1`, `1.6s`); `error` adds `.hb-blink` (`1.2s step-end` alternating `#DC2626` and `var(--background)`). |
| `ui/src/index.css` (lines 1081–1182, 1971–1983) | `color-mix()` status tokens & reduced motion | `.status-chip` computes light/dark fills from a single `--sc` variable (`color-mix(in srgb, var(--sc) 15%, white)` in light; `22%` alpha in dark). `@media (prefers-reduced-motion: reduce)` disables `.hb-pulse`, `.hb-blink`, `.agent-cap-slot`, `.agent-cap-online`, and forces `.agent-cap-liquid` to `height: 100%`. |
| `ui/src/components/ActiveAgentsPanel.tsx` | Live agent run cards (`AgentRunCard`) | 4-column responsive grid (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`). Active cards (`queued` / `running`) get `border-blue-500/25 bg-blue-500/[0.04]` + `animate-ping` dot, live `RunChatSurface` transcript, linked issue pill, and `ExternalLink` to `/agents/:agentId/runs/:runId`. |
| `ui/src/pages/StatusCards/StatusCardTile.tsx` | Summary status cards + drawer | Fixed-height (`h-72`) clickable card (`role="button"`, `tabIndex={0}`, `Enter`/`Space` keyboard support) with `stopPropagation()` on nested `DropdownMenu` actions, opening `StatusCardDetailDrawer`. |

**Click-on-Bot / Agent Behavior in Paperclip:**
- In `OrgChart.tsx`, clicking a `<Card data-org-card>` navigates to `agentUrl(agent)`. A `suppressNextCardClick` ref (400ms timeout after `touchGesture.current.moved > 6px`) prevents accidental navigation when panning or pinching on touchscreens.
- In `ActiveAgentsPanel.tsx`, clicking the top-right link opens `/agents/:agentId/runs/:runId` (`AgentDetail.tsx` with live WebSocket transcript).
- In `StatusCards/index.tsx`, clicking a tile opens `StatusCardDetailDrawer` (a slide-over drawer) and syncs the URL (`/status/:cardId`).

### 3.2 Department / Org Hierarchy Views

Paperclip implements **two complementary org views**:

1. **Spatial Pan/Zoom Tree (`ui/src/pages/OrgChart.tsx`):**
   - **Layout Algorithm:** Pure TypeScript recursive tree layout (`CARD_W = 200`, `CARD_H = 100`, `GAP_X = 32`, `GAP_Y = 80`, `PADDING = 60`).
     - `subtreeWidth(node)` computes horizontal span recursively: `Math.max(CARD_W, sum(childrenW) + gaps)`.
     - `layoutTree(node, x, y)` centers parent over children (`x + (totalW - CARD_W) / 2`) and spaces children left-to-right.
     - `layoutForest(roots)` places multiple root nodes side-by-side.
   - **Dual-Layer Rendering:**
     - **SVG Layer** (`pointer-events-none`, `<g transform="translate(pan.x, pan.y) scale(zoom)">`): Draws orthogonal elbow connectors `M x1 y1 L x1 midY L x2 midY L x2 y2` (`stroke="var(--border)"`, `strokeWidth={1.5}`).
     - **HTML Card Layer** (`transform: translate(pan.x px, pan.y px) scale(zoom)`, `transformOrigin: "0 0"`): Renders `<Card data-org-card>` at `(node.x, node.y)` with `AgentIcon`, status dot, name, role/title, adapter label, and `line-clamp-2` capabilities.
   - **Viewport Controls:** Mouse drag-to-pan (ignoring `[data-org-card]`), wheel zoom-toward-cursor (`clampZoom` `0.2`–`2.0`), 2-finger touch pinch-to-zoom, and floating `+` / `-` / `Maximize2` (Fit to Screen) buttons.

2. **Collapsible Indented Org Tree (`ui/src/pages/Agents.tsx` & `ui/src/pages/Org.tsx`):**
   - `Agents.tsx` includes a segmented `List` / `Org` view toggle (`effectiveView`, forced to `list` on mobile) and status filter tabs (`all | active | paused | error | builtin`).
   - `OrgTreeNode` indents children via `style={{ paddingLeft: depth * 24 }}` with `border-l border-border ml-4` vertical guide lines, rendering `AgentStatusCapsule`, `LiveRunIndicator`, metadata columns at `xl`, and `AgentStatusBadge`.

### 3.3 Standalone Workspace Layout & Clean Navigation

Paperclip avoids visual clutter on deep workspaces using a **3-tier shell** (`Layout.tsx`, `SidebarShell.tsx`, `SidebarContext.tsx`):
- **Collapsible Icon Rail (`SIDEBAR_RAIL_WIDTH = 64`):** Collapsing changes only container width (`overflow-hidden` clips labels) while keeping icon left-padding (`px-3` + `px-3` = `24px`) pixel-identical.
- **Two-Layer `SidebarShell`:** An in-flow spacer reserves `64px` (collapsed) or `240px` (expanded) so main content does not reflow on hover-peek; an `absolute` overlay panel expands to `240px` on hover/focus (`(hover: hover) and (pointer: fine)`).
- **Precedence-Ordered Collapse State:** `forceCollapsed` (when a `SecondarySidebar` is mounted, e.g. Settings or Apps) > `userCollapsed` (persisted in `localStorage`) > `routeRequestsCollapsed` (for focused workspaces).

### 3.4 Tech Stack Comparison (Paperclip vs. Ai-CEO)

| Concern | Paperclip (`ultron/ui`) | Ai-CEO (`f:\Ai-CEO`) | Adaptation Strategy |
|---|---|---|---|
| Framework & Routing | Vite 8 + `react-router-dom` v7 | Next.js 16.4 App Router + React 19.3 | Replace `useNavigate`/`Link` with `next/navigation` & `next/link` |
| Styling & Primitives | Tailwind v4 + `@base-ui/react` + `radix-ui` | Tailwind v4 + `@base-ui/react` + `shadcn` | Direct port; map colors to Ember tokens (`#09090b`, `#dc2626`, `#f59e0b`) |
| Motion | `motion` (`motion/react` v12) | `motion` (v14) + CSS keyframes | Direct port; honor `prefers-reduced-motion` |
| Data Fetching | `@tanstack/react-query` + `BroadcastChannel` | Server Components + Supabase Realtime (`RealtimeRefresher`) | Keep Server Components + `RealtimeRefresher`; no need to add React Query |

---

## 4. Security & License Check

### 4.1 License Compatibility
- **Paperclip License:** `MIT License` (`Copyright (c) 2025 Paperclip AI`, verified in `C:\Users\shree\Desktop\Projects\Oyelabs\paperclip\office paperclip\ultron\LICENSE` and `ui/package.json`).
- **Verdict:** **Cleared for adaptation.** Under MIT, Ai-CEO may copy, modify, and adapt UI components, CSS animations, and layout algorithms provided the Paperclip MIT copyright/permission notice is preserved in adapted component headers or `THIRD_PARTY_NOTICES`.

### 4.2 Security & Guardrail Audit
1. **No Secret/Path Leakage:** Paperclip's `AgentDetail.tsx` uses `redactHomePathUserSegments` and `redactCommandSecretText` before rendering tool/transcript output. Ai-CEO's bot inspector drawer must never render raw `events.payload` secrets or `env` values—only sanitized summaries and `content_items` previews.
2. **Policy Engine & Publish Gate Integrity:** Interactive buttons inside any bot desk/drawer (e.g., *"Run task"* or *"Approve draft"*) must **never** call connector functions directly. They must route through `POST /api/tasks/[id]/approve` (or `/reject`) or `runSingleTaskWorkflow` -> `checkPolicy` (`lib/policy/check.ts`) so `public: true` tools still enforce the `content_items` Publish Gate.
3. **SSR & Hydration Safety:** Paperclip's `SidebarContext.tsx` accesses `window.localStorage` and `window.matchMedia`. In Next.js 16, all such hooks must live in `"use client"` components with `typeof window !== "undefined"` guards and `useEffect` hydration to avoid SSR mismatches.
4. **XSS Prevention:** Avoid `dangerouslySetInnerHTML`. Render bot descriptions and draft previews as plain text or sanitized React nodes.

---

## 5. How to Add This to Ai-CEO (Exact Integration Points)

Ai-CEO already has `OrgMap` (`components/org-map.tsx`), `MarketingOffice` (`components/marketing-office.tsx` rendered in `app/agents/[id]/page.tsx`), `AgentIcon`/`AgentStatus` (`components/agent-chip.tsx`), and `SiteHeader` (`components/site-header.tsx`). Below is the exact integration map:

### 5.1 Database & Data Layer (No Breaking Schema Changes)
- **Existing Tables Used:** `tasks` (`agent`, `status`), `events` (`agent`, `type`, `payload`, `created_at`), `content_items` (`id`, `title`, `kind`, `channel`, `status`), `claims_library`, `market_gaps`, `mcp_servers` + `mcp_tools`.
- **Optional Additive Column (Phase 2):** Add `sub_agent_id text` (nullable) to `tasks` or store `bot_role` in `events.payload` so individual specialized bots inside `MarketingOffice` (e.g., `intel`, `seo`, `creative`, `scheduler`, `publisher`, `analytics`) show real per-bot live status (`running` / `awaiting` / `idle`) instead of a single department-wide `isWorking` boolean. **Built as `tasks.bot_id`**; the workspace status still matches on the task description (`deriveBotStatus`), and `MarketingOffice` still takes one `isWorking` flag.

### 5.2 `REGISTRY` (`lib/agents/registry.ts`) & `ROSTER` (`lib/agents/roster.ts`)
- Map each `REGISTRY.marketing.tools` key to its specialized bot desk in `components/marketing-office.tsx` (e.g., `ingest_product_surface` → `intel`, `draft_seo_article` → `seo`, `publish_article` → `publisher`). **Built** as `defaultTools` per bot and `botForTool()` in `lib/marketing/bots.ts`.
- Compute per-bot `WorkState` in TypeScript (`lib/agents/roster.ts`) from `tasks` + `events` (`tool_chosen`) so numbers and status always come from code, never the LLM.

### 5.3 Policy Engine, Publish Gate & Budget Rules (`lib/policy/`)
- Keep `checkPolicy` (`lib/policy/check.ts`) and `spendBlockedReason` (`lib/policy/budget.ts`) as the sole authority.
- In the Bot Inspector Drawer, surface `approval` / `publish_gate` status badges using Paperclip's `--sc` + `color-mix()` pattern, and link `needs_approval` items directly to the founder approval queue (`/` or `/rules`).

### 5.4 UI Components & Routes (`app/` & `components/`)
1. **CSS Animations (`app/globals.css`):**
   - Port `.hb-pulse`, `.hb-blink`, `.agent-cap-slot`, `.agent-cap-liquid`, `.agent-cap-online`, and `@media (prefers-reduced-motion: reduce)` rules, themed to Ember tokens (`--primary: #dc2626`, `--attention: #f59e0b`, `--success: #4ade80`).
2. **Reusable Presence Components (`components/`):**
   - `components/agent-status-capsule.tsx` — adapted from Paperclip `AgentStatusCapsule` (`StatusBadge.tsx`).
   - `components/agent-capsule.tsx` — adapted from Paperclip `AgentCapsule.tsx` for onboarding/agent birth & live status.
   - `components/bot-inspector-drawer.tsx` — slide-over drawer (adapted from `StatusCardDetailDrawer.tsx`) replacing the cramped inline right-column panel in `MarketingOffice` when a user clicks a bot.
3. **Interactive Org Hierarchy (`components/org-hierarchy-canvas.tsx`):**
   - Port Paperclip's `OrgChart.tsx` pan/zoom/pinch-to-zoom spatial tree (`layoutForest`, `subtreeWidth`, orthogonal SVG connectors, `suppressNextCardClick`) as an optional toggleable view on `/agents` (`List | Hierarchy`) alongside the existing `OrgMap` on `/`.
4. **Collapsible Sidebar & Standalone Department Workspace (`components/site-header.tsx` & `app/agents/[id]/page.tsx`):**
   - Add a `64px` collapsed rail toggle to `SiteHeader` (matching Paperclip `SidebarShell.tsx`) so `/agents/[id]` (and future `/departments/[id]` standalone workspaces) get maximum horizontal canvas for `MarketingOffice` and `ActiveAgentsPanel`-style live run cards.

---

## 6. Risks, Guardrails & Failure Modes

| Risk | Mitigation |
|---|---|
| **Touch pan/pinch triggers accidental bot click** | Port Paperclip's `TOUCH_MOVE_THRESHOLD = 6` + `suppressNextCardClick` (400ms capture guard) on all spatial canvas cards. |
| **SSR hydration mismatch in Next.js 16** | Keep `window.matchMedia` / `localStorage` reads inside `useEffect` (not render) in `"use client"` components. |
| **Motion sickness / WCAG 2.1 failure** | Wrap all `motion/react` animations with `useReducedMotion()` and include `@media (prefers-reduced-motion: reduce)` in `app/globals.css`. |
| **Stale live status across tabs** | Keep `RealtimeRefresher` (Supabase Realtime) as primary push; if adding polling fallback, use `navigator.locks` leader election like `useSharedPollingQuery`. |
| **Visual clutter on mobile** | Follow Paperclip's `Agents.tsx` pattern (`forceListView = isMobile`): fall back from pan/zoom canvas to a clean vertical card list below `768px`. |

---

## 7. Phased Implementation Roadmap (MVP → Production)

Status (2026-12-11): not followed as written. The standalone workspace, per-bot status, bot windows and a settings drawer shipped in the form described in §0; the capsules, inspector drawer, pan/zoom canvas and collapsible rail below are still open.

1. **Phase 1 — Visual Presence & Reduced-Motion Tokens (1–2 days):**
   - Add `.hb-pulse`, `.hb-blink`, and `AgentStatusCapsule` to `app/globals.css` and `components/agent-chip.tsx`.
   - Upgrade `MarketingOffice` bot nodes (`components/marketing-office.tsx`) with per-bot live status capsules derived from `tasks`/`events`.
2. **Phase 2 — Slide-Over Bot Inspector & Live Run Cards (2–3 days):**
   - Add `BotInspectorDrawer` (slide-over sheet) on click-on-bot in `MarketingOffice`, showing real-time `events`, `content_items` drafts, and `checkPolicy` / Publish Gate status.
   - Add `ActiveAgentsPanel`-style live task cards on `/agents` and `/agents/[id]`.
3. **Phase 3 — Pan/Zoom Org Hierarchy & Collapsible Rail (3–4 days):**
   - Port `OrgChart.tsx` pan/zoom/pinch canvas into `components/org-hierarchy-canvas.tsx` with `List | Hierarchy` toggle on `/agents`.
   - Add `64px` collapsible rail mode to `components/site-header.tsx` for clutter-free standalone department workspaces.

# Ai-CEO design system: Ember

Chosen by the founder on 24 Nov 2026 ("a modern SaaS app in a dark theme, red and black"). It replaces the bright Prism theme. A working dashboard: standard controls and layout, with the brand carried by palette, type and the sidebar.

## Palette (tokens in `app/globals.css`)

| Role | Token | Value |
|---|---|---|
| Shell (page ground) | `--background` | `#09090b` near black, with a faint red glow at the top |
| Cards | `--card` | `#111113`, hairline border `#232327`, deep soft shadow |
| Sidebar | `--sidebar` | `#0c0c0e` |
| Text | `--foreground` / `--muted-foreground` | `#f4f4f5` / `#a1a1aa` |
| Primary (actions, current nav, selection) | `--primary` | `#dc2626` crimson; soft fill `#2a1113` |
| Needs you (approvals, held by a rule) | `--attention` | `#f59e0b` amber; soft fill `#2a1f0b` |
| Good / warning / bad | `--success` / `--warning` / `--destructive` | `#4ade80` / `#fbbf24` / `#f87171` |

Dark by default, with a light version (`:root` holds light tokens, `.dark` the dark ones). The sun/moon button (`components/theme-toggle.tsx`, in the sidebar and the phone top bar) switches between them and remembers the choice in the browser; an inline script in `app/layout.tsx` applies it before the page paints. Red is the brand in both; amber marks anything waiting on the founder, so "needs you" never reads as an error.

## Layout

- **Desktop (lg and up):** a fixed 240px left sidebar with the wordmark, the nav (icon plus label; the current page gets a red bar and a red icon), and the live/paused status with the pause button at the bottom. The body is padded by the sidebar width (`lg:pl-60` in `app/layout.tsx`).
- **Phone and tablet:** a sticky top bar with the wordmark and pause button, and a nav row that scrolls sideways.

## Department colours

`lib/agents/colors.ts` keeps one colour per agent (executives in the red family) as small dots, bars and icon tiles only; text stays light for contrast. KPI sparklines use the red, orange, rose, zinc and amber chart colours.

## Type

- Unbounded (wide, confident) for page titles and the wordmark only.
- Geist for all UI, tables and numbers (tabular figures).
- Geist Mono only for code and tool names.

## Shape and motion

- Card radius 14px. Pills for badges and small controls.
- Motion: page sections rise in one after another (`[data-page]`), card grids and the team strip stagger (`[data-stagger]` with `--i`), report and tool panels slide open, the department bar grows in, cards lift on hover, and the theme switch crossfades. All of it is off for prefers-reduced-motion (CSS media query in `app/globals.css`; `MotionConfig` for the springs).
- Focus: 2px red outline. Selection and scrollbars are themed.

## Creative layer

- **Splash:** on every full load (not in-app navigation) the logo pops in, "Ai-CEO" sharpens into place in Unbounded and a red line fills; after about 2.5 seconds it fades and the page's entrance starts (`--boot` delays it). Pure CSS in `app/globals.css`, markup in `app/layout.tsx`.
- **Overview hero: the org map** (`components/org-map.tsx`). The company drawn as a live map: you at the top, the CEO in the centre, executives close around it, departments in a wide orbit. On load the lines draw outward from the CEO and agents pop into place; after that only real work moves (a red current to a working agent, an amber current up to you when a decision waits). Busy agents are full colour, idle ones step back. A plain sentence above it says what needs you. Phones get the team strip instead.
- **Backdrop:** a faint dot grid fading out from the top of every page (`.app-backdrop` in `app/layout.tsx`).
- **Card spotlight:** a soft red light follows the pointer across any card (`components/spotlight.tsx`; mouse only).
- **Attention:** the "Needs your approval" card has a glow that travels around its border (`.glow-ring`).
- **Working agents:** a spinning ring around the agent's icon (`.agent-ring`).
- **Buttons and titles:** red buttons get a light sweep on hover; page titles fade softly from top to bottom.

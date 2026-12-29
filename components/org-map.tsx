import Link from "next/link";
import { UserRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_ROSTER, EXECUTIVE_ROSTER, workState, type RosterAgent, type WorkState } from "@/lib/agents/roster";
import { agentColor } from "@/lib/agents/colors";
import { LinkPending } from "@/components/link-pending";
import { Badge } from "@/components/ui/badge";

// The Overview hero: the company as a live map. The founder at the top, the CEO
// in the middle, executives close around it, departments in a wide orbit.
// On load the lines draw outward from the CEO; after that only real work moves
// (red current to a working agent, amber current up to the founder when a
// decision waits). Phones get the team strip instead (too small to read here).

const W = 1000;
const H = 560;
const CEO = { x: 500, y: 290 };
const YOU = { x: 500, y: 54 };

type State = "running" | "awaiting" | "queued" | "idle";
const stateOf = (s: WorkState): State => (s.running ? "running" : s.awaiting ? "awaiting" : s.queued ? "queued" : "idle");

type Placed = RosterAgent & { x: number; y: number; work: WorkState; state: State };

function place(): Omit<Placed, "work" | "state">[] {
  const execs = EXECUTIVE_ROSTER.filter((a) => a.id !== "ceo");
  const execAngles = [205, 335, 90];
  const inner = execs.map((a, i) => {
    const r = (execAngles[i] * Math.PI) / 180;
    // Straight below, it must also clear the CEO's own label.
    return { ...a, x: CEO.x + 165 * Math.cos(r), y: CEO.y + (execAngles[i] === 90 ? 195 : 95) * Math.sin(r) };
  });
  // Departments orbit the CEO, leaving a gap at the top for the founder.
  const start = -55;
  const span = 290;
  const outer = DEPARTMENT_ROSTER.map((a, i) => {
    const r = ((start + (span * i) / (DEPARTMENT_ROSTER.length - 1)) * Math.PI) / 180;
    return { ...a, x: CEO.x + 430 * Math.cos(r), y: CEO.y + 200 * Math.sin(r) };
  });
  return [...inner, ...outer];
}

// A line from the CEO out to an agent, bent sideways by a fixed share of its
// length; every line bends the same way, so the map reads as a gentle swirl.
function curve(to: { x: number; y: number }) {
  const dx = to.x - CEO.x;
  const dy = to.y - CEO.y;
  const cx = CEO.x + dx / 2 - dy * 0.1;
  const cy = CEO.y + dy / 2 + dx * 0.1;
  return `M ${CEO.x} ${CEO.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

function list(names: string[]) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export async function OrgMap({
  business,
  runway,
}: {
  business: { id: string; name: string; goal: string; status: string };
  runway: number | null;
}) {
  const { data } = await getSupabase()
    .from("tasks")
    .select("agent, status, objectives!inner(business_id)")
    .eq("objectives.business_id", business.id)
    .in("status", ["running", "needs_approval", "queued"]);
  const open = data ?? [];

  const nodes: Placed[] = place().map((n) => {
    const work = workState(open, n.id);
    return { ...n, work, state: stateOf(work) };
  });
  const decisions = open.filter((t) => t.status === "needs_approval").length;
  const working = nodes.filter((n) => n.state === "running").map((n) => n.name);
  const lined = nodes.filter((n) => n.state === "queued").map((n) => n.name);

  const now = new Date();
  // ponytail: server clock decides morning or evening; use the founder's timezone once profiles store one.
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  const status: string[] = [];
  if (business.status === "paused") status.push("All agents are paused.");
  if (decisions) status.push(`${decisions} decision${decisions === 1 ? " is" : "s are"} waiting for you.`);
  if (working.length) status.push(`${list(working)} ${working.length === 1 ? "is" : "are"} working right now.`);
  if (lined.length) status.push(`${list(lined)} ${lined.length === 1 ? "has" : "have"} work lined up.`);
  if (!status.length) status.push("The whole team is idle. Set a goal below to put it to work.");

  return (
    <section className="org-hero flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {greeting}, {today}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl sm:text-5xl">{business.name}</h1>
          {runway !== null && (
            <Badge
              variant="outline"
              className={"bg-card tabular-nums " + (runway < 6 ? "border-destructive text-destructive" : "")}
            >
              {runway.toFixed(1)} months of runway
            </Badge>
          )}
        </div>
        <p className="max-w-prose text-muted-foreground">{business.goal}</p>
        <p className="max-w-prose text-base font-medium text-foreground">{status.join(" ")}</p>
      </div>

      <div className="org-map relative hidden w-full md:block" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible" aria-hidden>
          <path d={`M ${YOU.x} ${YOU.y} L ${CEO.x} ${CEO.y}`} className="org-edge" data-state={decisions ? "awaiting" : "idle"} pathLength={1} />
          {decisions > 0 && <path d={`M ${CEO.x} ${CEO.y} L ${YOU.x} ${YOU.y}`} className="org-flow" data-state="awaiting" />}
          {nodes.map((n, i) => {
            const d = curve(n);
            const delay = `${(0.15 + i * 0.05).toFixed(2)}s`;
            return (
              <g key={n.id} style={{ "--d": delay } as React.CSSProperties}>
                <path d={d} className="org-edge" data-state={n.state} pathLength={1} />
                {(n.state === "running" || n.state === "awaiting") && (
                  <path d={d} className="org-flow" data-state={n.state} data-dir={n.state === "awaiting" ? "in" : "out"} />
                )}
              </g>
            );
          })}
        </svg>

        <Node
          href="/team"
          x={YOU.x}
          y={YOU.y}
          size={52}
          label="You"
          sub={decisions ? `${decisions} to decide` : "nothing waiting"}
          state={decisions ? "awaiting" : "idle"}
          delay="0s"
          you
        />
        <Node
          href="/agents/ceo"
          x={CEO.x}
          y={CEO.y}
          size={68}
          label="CEO"
          sub={open.length ? `${open.length} task${open.length === 1 ? "" : "s"} out` : "give it a goal"}
          state={open.some((t) => t.status === "running") ? "running" : decisions ? "awaiting" : open.length ? "queued" : "idle"}
          delay="0.05s"
          agent={EXECUTIVE_ROSTER[0]}
        />
        {nodes.map((n, i) => (
          <Node
            key={n.id}
            href={n.id === "marketing" ? "/departments/marketing" : `/agents/${n.id}`}
            x={n.x}
            y={n.y}
            size={n.executive ? 50 : 44}
            label={n.name}
            sub={
              n.state === "running"
                ? "working"
                : n.state === "awaiting"
                  ? "needs your approval"
                  : n.state === "queued"
                    ? `${n.work.queued} queued`
                    : "idle"
            }
            state={n.state}
            delay={`${(0.45 + i * 0.05).toFixed(2)}s`}
            agent={n}
            newTab={!n.executive}
          />
        ))}

        <ul className="absolute bottom-0 left-0 flex flex-col gap-1.5 text-xs text-muted-foreground">
          <Legend state="running" label="Working" />
          <Legend state="awaiting" label="Waiting on you" />
          <Legend state="queued" label="Work lined up" />
          <Legend state="idle" label="Idle" />
        </ul>
      </div>
    </section>
  );
}

function Node({
  href,
  x,
  y,
  size,
  label,
  sub,
  state,
  delay,
  agent,
  you = false,
  newTab = false,
}: {
  href: string;
  x: number;
  y: number;
  size: number;
  label: string;
  sub: string;
  state: State;
  delay: string;
  agent?: RosterAgent;
  you?: boolean;
  newTab?: boolean;
}) {
  const Icon = agent?.icon ?? UserRound;
  return (
    <Link
      href={href}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      data-state={state}
      aria-label={`${label}: ${sub}`}
      className="org-node group absolute flex flex-col items-center gap-1.5 rounded-xl outline-offset-4"
      style={{ left: pct(x, W), top: pct(y, H), "--d": delay, "--half": `${size / 2}px` } as React.CSSProperties}
    >
      <span
        className={
          "org-dot relative flex items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110 " +
          (state === "running" ? "agent-ring " : "") +
          (you ? "org-you" : "")
        }
        style={{ width: size, height: size, background: you ? "var(--card)" : agentColor(agent?.id) }}
      >
        <Icon className={you ? "size-5 text-foreground" : "size-[45%] text-white"} aria-hidden />
      </span>
      <span className="flex flex-col items-center leading-tight">
        <span className="text-xs font-semibold whitespace-nowrap text-foreground">{label}</span>
        <span className="org-sub text-[11px] whitespace-nowrap text-muted-foreground">
          <LinkPending>{sub}</LinkPending>
        </span>
      </span>
    </Link>
  );
}

function Legend({ state, label }: { state: State; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <svg width="22" height="6" aria-hidden>
        <line x1="0" y1="3" x2="22" y2="3" className="org-edge org-legend" data-state={state} />
      </svg>
      {label}
    </li>
  );
}

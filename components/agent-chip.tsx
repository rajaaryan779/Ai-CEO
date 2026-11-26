import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PulseDot } from "@/components/pulse-dot";
import type { WorkState } from "@/lib/agents/roster";
import { AGENT_COLOR, agentColor, agentLabel } from "@/lib/agents/colors";

// A department's name with its colour dot; links to the agent's own page.
// `name` overrides the label (e.g. a person), and then it is not a link.
export function AgentChip({ agent, name, className = "" }: { agent: string | null; name?: string; className?: string }) {
  const inner = (
    <>
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: agentColor(agent) }} />
      {name ?? agentLabel(agent)}
    </>
  );
  const base = "inline-flex items-center gap-1.5 font-medium whitespace-nowrap " + className;
  if (!name && agent && agent !== "human" && agent in AGENT_COLOR) {
    return (
      <Link href={`/agents/${agent}`} className={base + " rounded-sm underline-offset-4 hover:underline"}>
        {inner}
      </Link>
    );
  }
  return <span className={base}>{inner}</span>;
}

// The signature: one goal split into department colours, sized by how much work each holds.
export function Spectrum({ counts, label }: { counts: Record<string, number>; label: string }) {
  const entries = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, n]) => s + n, 0);
  if (!total) return null;
  return (
    <figure className="flex flex-col gap-2">
      <div role="img" aria-label={label} data-grow className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
        {entries.map(([agent, n]) => (
          <span
            key={agent}
            title={`${agentLabel(agent)}: ${n}`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ background: agentColor(agent), width: `${(n / total) * 100}%` }}
          />
        ))}
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {entries.map(([agent, n]) => (
          <span key={agent} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: agentColor(agent) }} />
            {agentLabel(agent)} <span className="tabular-nums text-foreground">{n}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

// The agent's icon on its own colour: the avatar on agent cards.
// `working` adds a spinning ring (globals.css .agent-ring).
export function AgentIcon({
  agent,
  icon: Icon,
  size = "md",
  working = false,
}: {
  agent: string;
  icon: LucideIcon;
  size?: "sm" | "md";
  working?: boolean;
}) {
  return (
    <span
      className={
        "flex shrink-0 items-center justify-center shadow-sm " +
        (size === "sm" ? "size-8 rounded-lg" : "size-10 rounded-xl") +
        (working ? " agent-ring" : "")
      }
      style={{ background: agentColor(agent) }}
    >
      <Icon className={(size === "sm" ? "size-4" : "size-5") + " text-white"} aria-hidden />
    </span>
  );
}

// Working beats waiting on a person beats queued beats idle.
export function AgentStatus({ running, awaiting, queued, compact = false }: WorkState & { compact?: boolean }) {
  if (compact) {
    if (running) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
          <PulseDot className="size-1.5 shrink-0 rounded-full bg-primary" />
          working
        </span>
      );
    }
    if (awaiting) return <span className="text-xs font-medium text-attention">needs approval</span>;
    if (queued) return <span className="text-xs text-muted-foreground">{queued} queued</span>;
    return <span className="text-xs text-muted-foreground">idle</span>;
  }
  if (running) {
    return (
      <Badge variant="outline" className="inline-flex shrink-0 items-center gap-1.5 border-primary text-primary">
        <PulseDot className="size-1.5 shrink-0 rounded-full bg-primary" />
        working
      </Badge>
    );
  }
  if (awaiting) {
    return (
      <Badge variant="outline" className="shrink-0 border-transparent bg-attention-soft text-attention">
        needs approval
      </Badge>
    );
  }
  if (queued) return <Badge variant="secondary" className="shrink-0">{queued} queued</Badge>;
  return <Badge variant="secondary" className="shrink-0">idle</Badge>;
}

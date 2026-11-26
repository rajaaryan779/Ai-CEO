import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { ROSTER, workState } from "@/lib/agents/roster";
import { AgentIcon, AgentStatus } from "@/components/agent-chip";

// Overview: every agent as a small card, busiest first, so the founder sees at a
// glance who is working, who waits on them and who is idle. Each card opens the
// agent's own page.
export async function TeamStrip({ businessId }: { businessId: string }) {
  const { data } = await getSupabase()
    .from("tasks")
    .select("agent, status, objectives!inner(business_id)")
    .eq("objectives.business_id", businessId)
    .in("status", ["running", "needs_approval", "queued"]);
  const open = data ?? [];

  const rank = (s: ReturnType<typeof workState>) => (s.running ? 0 : s.awaiting ? 1 : s.queued ? 2 : 3);
  const agents = ROSTER.map((a, i) => ({ ...a, i, state: workState(open, a.id) })).sort(
    (a, b) => rank(a.state) - rank(b.state) || a.i - b.i,
  );
  const busy = agents.filter((a) => rank(a.state) < 3).length;

  return (
    <section aria-labelledby="team-strip-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="team-strip-title" className="text-base font-semibold">
          Your team <span className="font-normal text-muted-foreground">({busy} of {agents.length} busy)</span>
        </h2>
        <Link href="/agents" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          All agents <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {/* Phones: one row you swipe sideways. Bigger screens: a grid. */}
      <ul data-stagger className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-8">
        {agents.map((a, i) => (
          <li key={a.id} className="w-32 shrink-0 snap-start sm:w-auto" style={{ "--i": i } as React.CSSProperties}>
            <Link
              href={`/agents/${a.id}`}
              className="flex h-full flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm transition-[transform,border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-md motion-safe:hover:-translate-y-0.5"
            >
              <AgentIcon agent={a.id} icon={a.icon} size="sm" working={a.state.running > 0} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-medium">{a.name}</span>
                <AgentStatus {...a.state} compact />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

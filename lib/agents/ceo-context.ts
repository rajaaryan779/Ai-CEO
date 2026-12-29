import { getSupabase } from "@/lib/supabase/server";
import { departmentLoads } from "@/lib/agents/ceo-loop";
import { agentLabel } from "@/lib/agents/colors";
import { DIRECT_OBJECTIVE_TEXT } from "@/lib/agents/direct-objective";
import { DEPARTMENT_IDS } from "@/lib/agents/registry";
import { KPIS } from "@/lib/kpis/metrics";

type Finding = { title?: string; severity?: string };
type Recommendation = { action?: string; owner?: string };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// The latest report of each executive and department head that writes them, newest first.
export async function latestReports(businessId: string) {
  const { data } = await getSupabase()
    .from("reports")
    .select("agent, headline, summary, findings:body->findings, recommendations:body->recommendations, created_at")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(40);
  const latest = new Map<string, NonNullable<typeof data>[number]>();
  for (const r of data ?? []) if (!latest.has(r.agent)) latest.set(r.agent, r);
  return [...latest.values()];
}

// What the CEO knows about the company right now, from every agent connected to it. Used when
// it plans, reviews a goal and chats, so all three reason from the same facts.
export async function companySituation(businessId: string): Promise<string> {
  const supabase = getSupabase();
  const [reports, { data: goals }, { data: tasks }, { data: taskReports }, { data: reviews }, { data: kpis }, { data: servers }] = await Promise.all([
    latestReports(businessId),
    supabase.from("objectives").select("id, text").eq("business_id", businessId).eq("status", "active").eq("kind", "goal").neq("text", DIRECT_OBJECTIVE_TEXT).order("created_at", { ascending: false }).limit(8),
    supabase
      .from("tasks")
      .select("agent, status, summary:result->>summary, reason:result->>reason, objectives!inner(business_id)")
      .eq("objectives.business_id", businessId)
      // Older tasks can belong to departments that no longer exist.
      .in("agent", [...DEPARTMENT_IDS, "human"])
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("events")
      .select("agent, bot:payload->>bot_id, ok:payload->ok, summary:payload->>summary")
      .eq("business_id", businessId)
      .eq("type", "department_report_to_ceo")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("events")
      .select("objective_id:payload->>objective_id, outcome:payload->>outcome, summary:payload->>summary")
      .eq("business_id", businessId)
      .eq("type", "ceo_review")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("kpi_snapshots").select("metric, value, source").eq("business_id", businessId).order("ts", { ascending: false }).limit(100),
    supabase.from("mcp_servers").select("name, departments").eq("business_id", businessId).eq("status", "ok"),
  ]);

  const kpiLines = KPIS.flatMap((k) => {
    const row = (kpis ?? []).find((r) => r.metric === k.metric);
    return row ? [`- ${k.label} [${k.metric}]: ${k.format(Number(row.value))}${row.source === "simulated" ? " (simulated, not real data)" : ""}`] : [];
  });
  const loads = departmentLoads((tasks ?? []).map((t) => ({ agent: t.agent, status: t.status, result: { summary: t.summary, reason: t.reason } })));
  const section = (title: string, lines: string[], empty: string) => `${title}:\n${lines.length ? lines.join("\n") : empty}`;

  return [
    section("KPIs", kpiLines, "No KPI data yet."),
    section(
      "Active goals",
      (goals ?? []).map((g) => {
        const review = (reviews ?? []).find((r) => r.objective_id === g.id);
        return `- ${clip(g.text, 200)}${review ? ` (your last review, ${review.outcome}: ${clip(review.summary ?? "", 200)})` : ""}`;
      }),
      "None.",
    ),
    section(
      "Department workload (latest 100 tasks)",
      loads.map((d) => `- ${agentLabel(d.agent)}: ${d.done} done, ${d.failed} failed, ${d.open} open, ${d.awaiting} waiting on the founder${d.reason ? `; latest failure: ${d.reason}` : ""}`),
      "No tasks yet.",
    ),
    section(
      "Latest report from each executive and department head",
      reports.map((r) => {
        const findings = ((r.findings ?? []) as Finding[]).slice(0, 3).map((f) => `${f.severity}: ${f.title}`);
        const recs = ((r.recommendations ?? []) as Recommendation[]).slice(0, 3).map((x) => `${x.action} (${x.owner})`);
        return (
          `- ${agentLabel(r.agent)}, ${r.created_at.slice(0, 10)}: ${r.headline}. ${clip(r.summary ?? "", 300)}` +
          (findings.length ? ` Findings: ${findings.join("; ")}.` : "") +
          (recs.length ? ` Recommends: ${recs.join("; ")}.` : "")
        );
      }),
      "None yet.",
    ),
    section(
      "Latest task reports to you",
      (taskReports ?? []).map((r) => `- ${agentLabel(r.agent)}${r.bot ? `/${r.bot}` : ""}${r.ok === false ? " (failed)" : ""}: ${clip(r.summary ?? "no summary", 240)}`),
      "None yet.",
    ),
    section("Connected outside tools", (servers ?? []).map((s) => `- ${s.name} (used by: ${(s.departments ?? []).join(", ")})`), "None."),
  ].join("\n\n");
}

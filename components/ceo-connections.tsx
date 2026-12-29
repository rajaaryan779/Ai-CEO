import Link from "next/link";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_ROSTER, EXECUTIVE_ROSTER } from "@/lib/agents/roster";
import { latestReports } from "@/lib/agents/ceo-context";
import { MARKETING_BOTS } from "@/lib/marketing/bots";
import { loadBotSecretsSafe } from "@/lib/marketing/workspace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Row = { key: string; name: string; href: string; gives: string; note: string | null; indent?: boolean };

// Everyone who works with the CEO: what each one gives it, its latest report, and what it runs on.
export async function CeoConnections({ businessId }: { businessId: string }) {
  const [secrets, reports, { data: servers }, { data: taskReports }] = await Promise.all([
    loadBotSecretsSafe(businessId),
    latestReports(businessId),
    getSupabase().from("mcp_servers").select("name").eq("business_id", businessId).eq("status", "ok"),
    getSupabase()
      .from("events")
      .select("agent, bot:payload->>bot_id, summary:payload->>summary")
      .eq("business_id", businessId)
      .eq("type", "department_report_to_ceo")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const headline = (agent: string) => reports.find((r) => r.agent === agent)?.headline ?? null;
  const taskNote = (agent: string, bot?: string) =>
    (taskReports ?? []).find((r) => r.agent === agent && (!bot || r.bot === bot))?.summary ?? null;

  const rows: Row[] = [
    ...EXECUTIVE_ROSTER.filter((e) => e.id !== "ceo").map((e) => ({
      key: e.id,
      name: e.name,
      href: `/agents/${e.id}`,
      gives: "Advises the CEO with its reviews",
      note: headline(e.id),
    })),
    ...DEPARTMENT_ROSTER.flatMap((d) => [
      { key: d.id, name: d.name, href: `/agents/${d.id}`, gives: "Takes tasks and reports back", note: taskNote(d.id) ?? headline(d.id) },
      ...(d.id === "marketing"
        ? MARKETING_BOTS.map((b) => ({
            key: b.id,
            name: b.name,
            href: `/departments/marketing/agents/${b.id}`,
            gives: b.defaultTools.length ? "Takes tasks and reports back" : "Has no tools yet, so the CEO can't give it tasks",
            note: taskNote("marketing", b.id),
            indent: true,
          }))
        : []),
    ]),
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Connected to the CEO</CardTitle>
        <p className="text-sm text-muted-foreground">
          An agent without its own API key uses the Claude sign-in on this computer. Open an agent to add its key.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <ul className="flex flex-col divide-y">
          {rows.map((r) => {
            const provider = secrets.get(r.key)?.provider;
            return (
              <li key={r.key} className={`flex items-start justify-between gap-4 py-2.5 ${r.indent ? "pl-5" : ""}`}>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <Link href={r.href} className="w-fit font-medium underline-offset-4 hover:underline">
                    {r.name}
                  </Link>
                  <span className="text-xs text-muted-foreground">{r.gives}</span>
                  {r.note && <span className="line-clamp-1 text-xs text-muted-foreground">Latest: {r.note}</span>}
                </span>
                <span className={`shrink-0 text-xs ${provider ? "text-success" : "text-muted-foreground"}`}>
                  {provider ? `Own key: ${provider}` : "Claude sign-in"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="border-t pt-4 text-muted-foreground">
          Outside tools: {servers?.length ? servers.map((s) => s.name).join(", ") : "none connected"}.{" "}
          <Link href="/connections" className="underline underline-offset-4 hover:text-foreground">
            Manage connections
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

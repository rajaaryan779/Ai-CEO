import { Users, UserPlus, ClipboardList } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_IDS, departmentDef } from "@/lib/agents/registry";
import { teamFor } from "@/lib/team";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import {
  AddMemberForm,
  AssignTaskForm,
  CompleteTaskButtons,
  ExpertReviewerToggle,
  RemoveMemberButton,
} from "@/components/team-forms";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

const deptName = (id: string) =>
  (DEPARTMENT_IDS as string[]).includes(id) ? departmentDef(id as (typeof DEPARTMENT_IDS)[number]).name : id;

export default async function TeamPage() {
  await requirePageSession();
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [team, { data: tasks }, { data: goals }] = await Promise.all([
    teamFor(business.id),
    supabase
      .from("tasks")
      .select("id, description, status, result, created_at, assignee_id, objectives!inner(business_id, text, kind)")
      .eq("objectives.business_id", business.id)
      .eq("agent", "human")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("objectives").select("id, text").eq("business_id", business.id).eq("kind", "goal").eq("status", "active"),
  ]);

  const nameOf = (id: string | null) => team.find((m) => m.id === id)?.name ?? "Unassigned";
  const open = (tasks ?? []).filter((t) => t.status === "queued");
  const finished = (tasks ?? []).filter((t) => t.status !== "queued").slice(0, 10);

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/team" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Team</h1>
          <p className="text-sm text-muted-foreground">
            The people who supervise the agents and take the work agents can&apos;t do. {team.length} member
            {team.length === 1 ? "" : "s"} · {open.length} open task{open.length === 1 ? "" : "s"} for people.
            {!process.env.NOTIFY_WEBHOOK_URL &&
              " Set NOTIFY_WEBHOOK_URL (a Slack, Discord or Zapier webhook) to send people alerts."}
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-muted-foreground" aria-hidden />
              Open tasks for people
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {open.length ? (
              <ul className="flex flex-col divide-y">
                {open.map((t) => {
                  const goal = t.objectives as unknown as { text: string; kind: string };
                  return (
                    <li key={t.id} className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-col gap-1 text-sm">
                        <span>
                          <Badge variant="outline" className="mr-2">
                            {nameOf(t.assignee_id)}
                          </Badge>
                          {t.description}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {goal.kind === "goal" ? `For "${goal.text}" · ` : ""}assigned{" "}
                          {new Date(t.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="shrink-0">
                        <CompleteTaskButtons taskId={t.id} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing waiting on people right now.</p>
            )}
            <div className="border-t pt-4">
              <AssignTaskForm
                people={team.map((m) => ({ value: m.id, label: m.title ? `${m.name} (${m.title})` : m.name }))}
                objectives={(goals ?? []).map((g) => ({ value: g.id, label: g.text }))}
              />
            </div>
            {finished.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t pt-4 text-sm">
                <p className="text-sm font-semibold text-foreground">Recently finished</p>
                {finished.map((t) => {
                  const r = t.result as { summary?: string; reason?: string; by?: string } | null;
                  return (
                    <p key={t.id} className="text-muted-foreground">
                      <Badge variant={t.status === "done" ? "default" : "destructive"} className="mr-2">
                        {t.status === "done" ? "done" : "couldn't do"}
                      </Badge>
                      {t.description}
                      {r && `: ${r.by ? `${r.by}: ` : ""}${r.summary ?? r.reason ?? ""}`}
                    </p>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-muted-foreground" aria-hidden />
              Members
            </CardTitle>
          </CardHeader>
          <CardContent>
            {team.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Supervises</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">
                        {m.name}
                        {m.expert_reviewer && (
                          <Badge variant="outline" className="ml-2">
                            Expert reviewer
                          </Badge>
                        )}
                        {m.email && <span className="block text-xs font-normal text-muted-foreground">{m.email}</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{m.title ?? "Not set"}</TableCell>
                      <TableCell className="min-w-40 whitespace-normal">
                        {m.owns.length ? m.owns.map(deptName).join(", ") : <span className="text-muted-foreground">None</span>}
                      </TableCell>
                      <TableCell className="space-x-1.5 text-right">
                        <ExpertReviewerToggle id={m.id} name={m.name} on={m.expert_reviewer} />
                        <RemoveMemberButton id={m.id} name={m.name} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">No team members yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="size-4 text-muted-foreground" aria-hidden />
              Add a team member
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AddMemberForm departments={DEPARTMENT_IDS.map((id) => ({ value: id, label: departmentDef(id).name }))} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

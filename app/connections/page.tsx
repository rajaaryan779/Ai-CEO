import { Plug, PlusCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { DEPARTMENT_IDS, departmentDef } from "@/lib/agents/registry";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SiteHeader } from "@/components/site-header";
import { AddMcpServerForm, McpServerItem, type McpServerView } from "@/components/mcp-connections";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  // Never select secrets: there are none stored, only env var names.
  const { data } = await supabase
    .from("mcp_servers")
    .select(
      "id, name, departments, transport, url, command, args, token_env, headers, env_vars, publishes, status, last_error, tested_at, mcp_tools(id, name, description, permission)",
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: true });
  const servers: McpServerView[] = (data ?? []).map(({ mcp_tools, tested_at, ...s }) => ({
    ...s,
    tested: tested_at
      ? new Date(tested_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : null,
    tools: [...(mcp_tools ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  }));
  const departments = DEPARTMENT_IDS.map((id) => ({ value: id, label: departmentDef(id).name }));

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader paused={business.status === "paused"} current="/connections" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Connections</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            MCP (Model Context Protocol) is a standard plug that lets your agents use another app&rsquo;s tools, such as
            publishing a WordPress post or adding a HubSpot contact, without a custom integration. Every connected tool needs
            your approval each time an agent wants to use it, until you mark that tool Allowed.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plug className="size-4 text-muted-foreground" aria-hidden />
              Connected servers
            </CardTitle>
          </CardHeader>
          <CardContent>
            {servers.length ? (
              <ul className="flex flex-col divide-y">
                {servers.map((s) => (
                  <McpServerItem key={s.id} server={s} departments={departments} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nothing connected yet. Connecting a server, for example WordPress, Notion or Mailchimp, gives the agents you
                choose its tools, each one held for your approval.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PlusCircle className="size-4 text-muted-foreground" aria-hidden />
              Add a server
            </CardTitle>
          </CardHeader>
          <CardContent>
            <AddMcpServerForm departments={departments} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

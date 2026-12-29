import { headers } from "next/headers";
import { PenLine, FileUp, Webhook, Database, Mail } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { KPIS } from "@/lib/kpis/metrics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { ManualKpiForm, CsvKpiUpload } from "@/components/kpi-intake";
import { emailLive } from "@/lib/connectors/email";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

const EXAMPLE = `[
  { "metric": "revenue_booked_usd", "value": 18500, "date": "2026-11-24" },
  { "metric": "qualified_leads_per_week", "value": 14 }
]`;

export default async function DataPage() {
  await requirePageSession();
  const supabase = getSupabase();

  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) {
    return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;
  }

  const [{ data: recent }, { count: realCount }, { count: subscriberCount }, { data: suppressions }] = await Promise.all([
    supabase
      .from("kpi_snapshots")
      .select("id, metric, value, source, ts")
      .eq("business_id", business.id)
      .order("ts", { ascending: false })
      .limit(20),
    supabase
      .from("kpi_snapshots")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .neq("source", "simulated"),
    supabase.from("email_subscribers").select("id", { count: "exact", head: true }).eq("business_id", business.id),
    supabase.from("email_suppressions").select("reason").eq("business_id", business.id),
  ]);
  const suppressedBy = (reason: string) => (suppressions ?? []).filter((s) => s.reason === reason).length;
  const sendingOn = emailLive();

  const h = await headers();
  const intakeUrl = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/api/ingest/kpis`;
  const intakeOn = Boolean(process.env.INGEST_TOKEN);

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/data" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Data</h1>
          <p className="text-sm text-muted-foreground">
            Feed the AI CEO real numbers, from any tool. {realCount ?? 0} real data points so far; everything
            else is simulated.
          </p>
        </header>

        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <PenLine className="size-4 text-muted-foreground" aria-hidden />
                Add a number
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ManualKpiForm metrics={KPIS.map(({ metric, label }) => ({ metric, label }))} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileUp className="size-4 text-muted-foreground" aria-hidden />
                Upload a spreadsheet
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CsvKpiUpload />
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Webhook className="size-4 text-muted-foreground" aria-hidden />
              Connect a tool
            </CardTitle>
            <Badge variant={intakeOn ? "default" : "secondary"}>{intakeOn ? "on" : "off"}</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <p className="text-muted-foreground">
              Any tool that can send a web request can push numbers here: Stripe, a spreadsheet, or connector
              services like Zapier, Make and n8n. Add a &quot;Webhook&quot; or &quot;HTTP request&quot; step that
              sends a POST to this link:
            </p>
            <code className="rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">{intakeUrl}</code>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="font-medium">Header</span>
                <code className="rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">
                  Authorization: Bearer &lt;INGEST_TOKEN&gt;
                </code>
                <span className="font-medium">Body (JSON)</span>
                <p className="text-muted-foreground">
                  One data point, or a list of up to 1,000. <code>date</code> is optional and defaults to now.
                </p>
              </div>
              <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs">{EXAMPLE}</pre>
            </div>
            {!intakeOn && (
              <p className="text-muted-foreground">
                It&apos;s off because no token is set. Add <code>INGEST_TOKEN</code> to the server&apos;s
                environment (<code>.env.local</code> locally), then restart the server.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="size-4 text-muted-foreground" aria-hidden />
              Newsletter list
            </CardTitle>
            <Badge variant={sendingOn ? "default" : "secondary"}>{sendingOn ? "sending on" : "dry run"}</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Subscribers with consent", subscriberCount ?? 0],
                ["Unsubscribed", suppressedBy("unsubscribe")],
                ["Bounced or complained", suppressedBy("bounce") + suppressedBy("complaint")],
                ["Removed by hand", suppressedBy("manual")],
              ].map(([label, n]) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="text-muted-foreground">
              Newsletters go only to subscribers with consent, minus everyone on the suppression list (shared with
              Sales).{" "}
              {sendingOn
                ? "Approved editions are sent for real."
                : "Until RESEND_API_KEY and NEWSLETTER_FROM are set, approved editions are counted but not sent."}
            </p>
          </CardContent>
        </Card>

        <section>
          <h2 className="mb-3 flex items-center gap-1.5 text-xl font-bold">
            <Database className="size-4 text-muted-foreground" aria-hidden />
            Latest data points
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(recent ?? []).map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.metric}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.value).toLocaleString()}</TableCell>
                  <TableCell>
                    <Badge variant={r.source === "simulated" ? "secondary" : "default"}>{r.source}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{new Date(r.ts).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>
    </div>
  );
}

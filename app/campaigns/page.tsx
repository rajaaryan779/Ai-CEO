import Link from "next/link";
import { ArrowRight, Copy, Megaphone, NotebookPen, Plug, Rocket, Flag } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { KPIS } from "@/lib/kpis/metrics";
import { HIT_PCT, progressPct } from "@/lib/campaigns/math";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { CampaignActions, CampaignBriefForm } from "@/components/campaign-forms";
import { RunExecutivesButton } from "@/components/run-executives-button";
import { AcceptRecommendationButton } from "@/components/accept-recommendation-button";
import { CopyArticleList } from "@/components/copy-article-list";
import { copyArticle } from "@/lib/marketing/copy-article";
import { departmentFor } from "@/lib/agents/recommendations";
import { servesDepartment } from "@/lib/mcp/names";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

type Campaign = {
  id: string;
  name: string;
  goal: string;
  audience: string;
  segment: string | null;
  pillar: string | null;
  message: string;
  channels: string[];
  offer: string | null;
  budget_usd: number;
  tier: number;
  target_metric: string;
  target_value: number;
  no_result_value: number | null;
  baseline_value: number | null;
  end_date: string;
  status: "draft" | "approved" | "completed" | "cancelled";
  approved_at: string | null;
  created_at: string;
  readout: {
    facts: {
      baseline: number | null;
      final: number | null;
      change: number | null;
      progress_pct: number | null;
      hit: boolean;
      budget_usd: number;
      tool_spend_usd: number;
      model_cost_usd: number;
      tasks: { total: number; done: number; failed: number; waiting: number; queued: number };
      departments: string[];
    };
    learnings: { agent: string; text: string }[];
    note: string | null;
  } | null;
};

const STATUS: Record<Campaign["status"], { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  draft: { label: "Draft", variant: "outline" },
  approved: { label: "Running", variant: "default" },
  completed: { label: "Completed", variant: "secondary" },
  cancelled: { label: "Cancelled", variant: "outline" },
};

const fmt = (metric: string, v: number | null) =>
  v === null ? "no data" : (KPIS.find((k) => k.metric === metric)?.format(v) ?? String(v));
const label = (metric: string) => KPIS.find((k) => k.metric === metric)?.label ?? metric;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Stat({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted-foreground">{name}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </div>
  );
}

function Brief({ c }: { c: Campaign }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{c.name}</span>
        <Badge variant={STATUS[c.status].variant}>{STATUS[c.status].label}</Badge>
        <Badge variant="outline">Tier {c.tier}</Badge>
      </span>
      <span className="text-muted-foreground">{c.goal}</span>
      <span className="text-xs text-muted-foreground">
        &ldquo;{c.message}&rdquo; · {c.audience}
        {c.segment && ` · segment ${c.segment}`}
        {c.pillar && ` · pillar ${c.pillar}`}
        {c.channels.length > 0 && ` · ${c.channels.join(", ")}`}
        {c.offer && ` · offer: ${c.offer}`} · budget ${Number(c.budget_usd)} · {label(c.target_metric)} to{" "}
        {fmt(c.target_metric, Number(c.target_value))} by {day(c.end_date)}
      </span>
    </div>
  );
}

export default async function CampaignsPage() {
  await requirePageSession();
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [{ data: rows }, { data: snapshots }, { data: review }, { data: mcpServers }, { data: articles }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(40),
    supabase
      .from("kpi_snapshots")
      .select("metric, value")
      .eq("business_id", business.id)
      .order("ts", { ascending: false })
      .limit(200),
    supabase
      .from("reports")
      .select("id, headline, summary, body, created_at")
      .eq("business_id", business.id)
      .eq("agent", "marketing")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("mcp_servers")
      .select("id, name, departments, status, mcp_tools(permission)")
      .eq("business_id", business.id)
      .order("created_at", { ascending: true }),
    // Approved only: copying an article out is publishing it too.
    supabase
      .from("content_items")
      .select("id, title, body, seo, status, published_url")
      .eq("business_id", business.id)
      .eq("kind", "article")
      .in("status", ["approved", "published"])
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const copyRows = (articles ?? []).map((a) => ({
    ...copyArticle(a),
    id: a.id as string,
    live_url: a.status === "published" ? (a.published_url as string | null) : null,
  }));
  const marketingServers = (mcpServers ?? []).filter((s) => servesDepartment(s.departments ?? [], "marketing"));
  const reviewBody = (review?.body ?? {}) as {
    findings?: { title: string; detail: string; severity: string }[];
    recommendations?: { action: string; owner: string; why: string; task_id?: string }[];
  };
  const campaigns = (rows ?? []) as Campaign[];
  const latest = new Map<string, number>();
  for (const s of snapshots ?? []) if (!latest.has(s.metric)) latest.set(s.metric, Number(s.value));

  const active = campaigns.filter((c) => c.status === "draft" || c.status === "approved");
  const finished = campaigns.filter((c) => c.status === "completed" || c.status === "cancelled");
  const completed = campaigns.filter((c) => c.status === "completed");
  const hits = completed.filter((c) => c.readout?.facts.hit).length;

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/campaigns" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Campaigns</h1>
          <p className="text-sm text-muted-foreground">
            Write a brief, approve it, and the CEO plans the work. Halfway through you get an alert if it is below its
            floor; at the end date the readout computes the numbers and saves what was learned.{" "}
            {completed.length > 0 &&
              `Hit rate: ${hits} of ${completed.length} completed campaign${completed.length === 1 ? "" : "s"} reached at least ${HIT_PCT}% of the way to target.`}
          </p>
        </header>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <NotebookPen className="size-4 text-muted-foreground" aria-hidden />
              Weekly Marketing review
            </CardTitle>
            <RunExecutivesButton
              endpoint="/api/marketing/review"
              label="Run weekly review"
              started="Started. The review appears here in about a minute."
            />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {review ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Written {new Date(review.created_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
                <p className="text-base font-medium">{review.headline}</p>
                <p className="text-muted-foreground">{review.summary}</p>
                {(reviewBody.findings ?? []).length > 0 && (
                  <ul className="flex flex-col gap-1.5">
                    {(reviewBody.findings ?? []).map((f, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span
                          className={
                            "mt-1.5 size-2 shrink-0 rounded-full " +
                            (f.severity === "critical" ? "bg-destructive" : f.severity === "warning" ? "bg-amber-500" : "bg-muted-foreground")
                          }
                        />
                        <span>
                          <span className="font-medium">{f.title}</span> <span className="text-muted-foreground">{f.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {(reviewBody.recommendations ?? []).map((r, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                    <div className="flex flex-col gap-1">
                      <span>
                        {r.action} <span className="text-xs text-muted-foreground">({r.owner.replaceAll("_", " ")})</span>
                      </span>
                      {r.task_id ? (
                        <Badge variant="secondary" className="w-fit text-xs">
                          task created
                        </Badge>
                      ) : (
                        departmentFor(r.owner) && <AcceptRecommendationButton reportId={review.id} index={i} owner={r.owner} />
                      )}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <p className="text-muted-foreground">
                No review yet. Each week Marketing reports on campaigns, content, what the publish check blocked, publishing
                and the newsletter list, then recommends next steps.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Rocket className="size-4 text-muted-foreground" aria-hidden />
              Draft and running
            </CardTitle>
          </CardHeader>
          <CardContent>
            {active.length ? (
              <ul className="flex flex-col divide-y">
                {active.map((c) => {
                  const baseline = c.baseline_value === null ? null : Number(c.baseline_value);
                  const current = latest.get(c.target_metric) ?? null;
                  const progress = progressPct(baseline, current, Number(c.target_value));
                  return (
                    <li key={c.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-col gap-3">
                        <Brief c={c} />
                        {c.status === "approved" && (
                          <div className="flex flex-wrap gap-x-6 gap-y-2">
                            <Stat name="Baseline" value={fmt(c.target_metric, baseline)} />
                            <Stat name="Now" value={fmt(c.target_metric, current)} />
                            <Stat name="Target" value={fmt(c.target_metric, Number(c.target_value))} />
                            <Stat name="Progress" value={progress === null ? "no data" : `${progress}%`} />
                            {c.no_result_value !== null && (
                              <Stat name="Floor" value={fmt(c.target_metric, Number(c.no_result_value))} />
                            )}
                          </div>
                        )}
                      </div>
                      <CampaignActions id={c.id} status={c.status} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No drafts or running campaigns. Write a brief below.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="size-4 text-muted-foreground" aria-hidden />
              New campaign brief
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CampaignBriefForm metrics={KPIS.map((k) => ({ value: k.metric, label: k.label }))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Copy className="size-4 text-muted-foreground" aria-hidden />
              Articles ready to copy
            </CardTitle>
          </CardHeader>
          <CardContent>
            {copyRows.length ? (
              <CopyArticleList articles={copyRows} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No approved articles yet. Once you approve one, copy it from here to any website, such as Medium or a guest blog.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Plug className="size-4 text-muted-foreground" aria-hidden />
              Connected tools
            </CardTitle>
            <Link href="/connections" className="text-sm text-primary underline-offset-4 hover:underline">
              Manage connections
            </Link>
          </CardHeader>
          <CardContent className="text-sm">
            {marketingServers.length ? (
              <ul className="flex flex-wrap gap-2">
                {marketingServers.map((s) => {
                  const usable = (s.mcp_tools ?? []).filter((t) => t.permission !== "blocked").length;
                  return (
                    <li key={s.id}>
                      <Badge variant={s.status === "ok" ? "default" : s.status === "error" ? "destructive" : "outline"}>
                        {s.name} · {s.status === "ok" ? `${usable} tool${usable === 1 ? "" : "s"}` : s.status === "error" ? "error" : "not tested"}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground">
                No MCP servers for Marketing yet. Connect one, for example WordPress or Mailchimp, and Marketing can use its
                tools, each held for your approval.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="size-4 text-muted-foreground" aria-hidden />
              Readouts
            </CardTitle>
          </CardHeader>
          <CardContent>
            {finished.length ? (
              <ul className="flex flex-col divide-y">
                {finished.map((c) => {
                  const f = c.readout?.facts;
                  return (
                    <li key={c.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                      <Brief c={c} />
                      {f && (
                        <>
                          <div className="flex flex-wrap gap-x-6 gap-y-2">
                            <Stat name="Result" value={f.hit ? "Hit" : "Missed"} />
                            <Stat name="Baseline" value={fmt(c.target_metric, f.baseline)} />
                            <Stat name="Final" value={fmt(c.target_metric, f.final)} />
                            <Stat name="Progress" value={f.progress_pct === null ? "no data" : `${f.progress_pct}%`} />
                            <Stat name="Spend" value={`$${f.tool_spend_usd} of $${f.budget_usd}`} />
                            <Stat name="Model cost" value={`$${f.model_cost_usd}`} />
                            <Stat
                              name="Tasks"
                              value={`${f.tasks.done} done · ${f.tasks.failed} failed · ${f.tasks.waiting + f.tasks.queued} open`}
                            />
                          </div>
                          {c.readout!.learnings.length > 0 && (
                            <ul className="flex flex-col gap-1 text-sm">
                              {c.readout!.learnings.map((l, i) => (
                                <li key={i}>
                                  <Badge variant="secondary" className="mr-2">
                                    {l.agent}
                                  </Badge>
                                  {l.text}
                                </li>
                              ))}
                            </ul>
                          )}
                          {c.readout!.note && <p className="text-xs text-muted-foreground">{c.readout!.note}</p>}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Finished campaigns and their readouts appear here.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

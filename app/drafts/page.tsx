import { FileText } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { htmlToText } from "@/lib/marketing/seo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";

export const dynamic = "force-dynamic";

type Result = { ok?: boolean; reason?: string; summary?: string; data?: { plan?: string; url?: string } };

// Everything the agents have produced: saved drafts in full, then what the other finished tasks reported.
export default async function DraftsPage() {
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const { data: objectives } = await supabase.from("objectives").select("id").eq("business_id", business.id);
  const [{ data: drafts }, { data: tasks }] = await Promise.all([
    supabase
      .from("content_items")
      .select("id, kind, channel, title, body, status, seo, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("tasks")
      .select("id, agent, description, status, result, updated_at")
      .in("objective_id", (objectives ?? []).map((o) => o.id))
      .in("status", ["done", "failed"])
      .order("updated_at", { ascending: false }),
  ]);

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/drafts" />

      <div data-page className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Drafts</h1>
          <p className="text-sm text-muted-foreground">
            What the agents have written. Nothing here has been published or sent. Check every claim against what the company has actually published.
          </p>
        </header>

        {(drafts ?? []).length === 0 && <p className="text-sm text-muted-foreground">No drafts saved yet.</p>}
        {(drafts ?? []).map((d) => (
          <Card key={d.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                <FileText className="size-4 text-muted-foreground" aria-hidden />
                {d.title}
                <Badge variant="secondary">{d.kind}</Badge>
                <Badge variant="outline">{d.status}</Badge>
              </CardTitle>
              {d.seo?.meta_description && <p className="text-xs text-muted-foreground">Meta description: {d.seo.meta_description}</p>}
            </CardHeader>
            <CardContent>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{htmlToText(d.body)}</pre>
            </CardContent>
          </Card>
        ))}

        <h2 className="text-xl font-bold">Other finished tasks</h2>
        {(tasks ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nothing finished yet.</p>}
        {(tasks ?? []).map((t) => {
          const r = (t.result ?? {}) as Result;
          return (
            <Card key={t.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <Badge variant="secondary">{t.agent}</Badge>
                  <Badge variant={t.status === "failed" ? "destructive" : "outline"}>{t.status}</Badge>
                  <span>{t.description}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {r.data?.plan ? (
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed">{r.data.plan}</pre>
                ) : (
                  <p className="text-muted-foreground">{r.summary ?? r.reason ?? "No details recorded."}</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

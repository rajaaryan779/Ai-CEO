import { FileText } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { htmlToText } from "@/lib/marketing/seo";
import { splitSlides } from "@/lib/marketing/creative";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DraftEditor } from "@/components/draft-editor";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { requirePageSession } from "@/lib/auth/page";
import { DraftActions } from "@/components/marketing/draft-actions";
import { loadOpenings } from "@/lib/marketing/draft-history";
import { postingTimes } from "@/lib/marketing/schedule";

export const dynamic = "force-dynamic";

type Result = { ok?: boolean; reason?: string; summary?: string; data?: { plan?: string; url?: string } };

// Everything the agents have produced: saved drafts in full, then what the other finished tasks reported.
export default async function DraftsPage() {
  await requirePageSession();
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const { data: objectives } = await supabase.from("objectives").select("id").eq("business_id", business.id);
  const [openings, times, { data: drafts }, { data: tasks }] = await Promise.all([
    loadOpenings(business.id),
    postingTimes(business.id),
    supabase
      .from("content_items")
      .select("id, kind, channel, title, body, status, seo, gate, created_at")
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
            What the agents have written. Each badge shows its state; nothing goes out without your approval. Check every claim against what the company has actually published.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Posting times ({times.timeZone})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm">
            {times.channels.map((t) => (
              <p key={t.channel}>
                <span className="font-medium">{t.channel}</span>: {t.hours.map((h) => `${h}:00`).join(" and ")}{" "}
                <span className="text-muted-foreground">({t.note})</span>
              </p>
            ))}
          </CardContent>
        </Card>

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
              {d.gate?.passed === false && (
                <p className="text-sm text-destructive">Needs your edit: {(d.gate.reasons ?? []).join("; ")}</p>
              )}
              {d.seo?.meta_description && <p className="text-xs text-muted-foreground">Meta description: {d.seo.meta_description}</p>}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {splitSlides(d.body).slides.length > 0 && (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {splitSlides(d.body).slides.map((slide, i) => (
                    // eslint-disable-next-line @next/next/no-img-element -- generated on request, saved by hand for posting
                    <img
                      key={i}
                      src={`/api/marketing/creative/${d.id}/card?slide=${i + 1}`}
                      alt={`Slide ${i + 1}: ${slide.heading}. ${slide.text}`}
                      width={216}
                      height={270}
                      loading="lazy"
                      className="shrink-0 rounded-lg border border-border"
                    />
                  ))}
                </div>
              )}
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{htmlToText(d.body)}</pre>
              {["draft", "blocked", "rejected"].includes(d.status) && (
                <DraftEditor id={d.id} title={d.title} body={d.body} isHtml={d.kind === "article"} />
              )}
              <DraftActions
                key={d.body}
                id={d.id}
                body={d.body}
                openings={openings.get(d.id) ?? []}
                canPick={["draft", "blocked", "rejected"].includes(d.status)}
                measurable={["social", "newsletter", "article"].includes(d.kind) && ["draft", "approved", "published"].includes(d.status)}
                published={d.status === "published"}
              />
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

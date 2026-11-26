import { AgentChip } from "@/components/agent-chip";
import Link from "next/link";
import { BookOpen, Search, Lightbulb, FilePlus } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { searchKnowledge } from "@/lib/knowledge/search";
import { KIND_LABEL, type DocumentKind } from "@/lib/knowledge/kinds";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { DocumentForm, DeleteDocumentButton, DistillLessonsButton } from "@/components/knowledge-forms";

export const dynamic = "force-dynamic";

// Search matches come back wrapped in « »; turn them into <mark> without rendering stored HTML.
function Highlighted({ text }: { text: string }) {
  return (
    <>
      {text.split(/(«[^»]*»)/).map((part, i) =>
        part.startsWith("«") ? (
          <mark key={i} className="rounded bg-primary/35 px-0.5 text-foreground">
            {part.slice(1, -1)}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; edit?: string }>;
}) {
  const { q = "", edit } = await searchParams;
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [{ data: documents }, { data: lessons }, hits] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, kind, body, updated_at")
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("lessons")
      .select("id, agent, text, confidence, source, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    q.trim() ? searchKnowledge(business.id, q, 5) : Promise.resolve([]),
  ]);

  const editing = edit ? (documents ?? []).find((d) => d.id === edit) : undefined;
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/knowledge" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Knowledge</h1>
          <p className="text-sm text-muted-foreground">
            Documents every agent searches before it plans or acts, and the lessons they&apos;ve learned.{" "}
            {(documents ?? []).length} document{(documents ?? []).length === 1 ? "" : "s"}.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="size-4 text-muted-foreground" aria-hidden />
              See what agents would find
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form action="/knowledge" method="get" className="flex gap-2">
              <Input
                name="q"
                defaultValue={q}
                placeholder="e.g. a customer on an annual plan wants a refund"
                aria-label="Search the knowledge base"
              />
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
            {q.trim() &&
              (hits.length ? (
                <ul className="flex flex-col gap-3">
                  {hits.map((h) => (
                    <li key={h.id} className="flex flex-col gap-1 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{h.title}</span>
                        <Badge variant="secondary">{KIND_LABEL[h.kind as DocumentKind] ?? h.kind}</Badge>
                      </div>
                      <p className="text-muted-foreground">
                        <Highlighted text={h.snippet} />
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No document matches. Agents would get no extra guidance.</p>
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FilePlus className="size-4 text-muted-foreground" aria-hidden />
              {editing ? `Edit "${editing.title}"` : "Add a document"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DocumentForm
              key={editing?.id ?? "new"}
              initial={
                editing
                  ? { id: editing.id, title: editing.title, kind: editing.kind as DocumentKind, body: editing.body }
                  : undefined
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4 text-muted-foreground" aria-hidden />
              Documents
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(documents ?? []).length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Words</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(documents ?? []).map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="min-w-40 font-medium whitespace-normal">{d.title}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{KIND_LABEL[d.kind as DocumentKind] ?? d.kind}</Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-sm">{words(d.body).toLocaleString()}</TableCell>
                      <TableCell className="text-muted-foreground">{new Date(d.updated_at).toLocaleDateString()}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Link
                          href={`/knowledge?edit=${d.id}`}
                          className="mr-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Edit
                        </Link>
                        <DeleteDocumentButton id={d.id} title={d.title} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">
                No documents yet. Start with the ones agents need most: refund policy, support how-tos, pricing,
                brand voice.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Lightbulb className="size-4 text-muted-foreground" aria-hidden />
              Lessons
            </CardTitle>
            <DistillLessonsButton />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              &quot;Distill lessons&quot; reads recent results (what each agent predicted vs. what happened) and writes
              clear lessons the agents follow next time. One model call per run.
            </p>
            {(lessons ?? []).length ? (
              <ul className="flex flex-col divide-y">
                {(lessons ?? []).map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-4 py-2 text-sm">
                    <span>
                      <AgentChip agent={l.agent} className="mr-2 text-xs" />
                      {l.text}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <Badge variant={l.source === "distilled" ? "default" : "secondary"}>
                        {l.source === "distilled" ? "written by model" : "template"}
                      </Badge>
                      <Badge variant="outline" className="tabular-nums">
                        {Math.round(Number(l.confidence) * 100)}%
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No lessons yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

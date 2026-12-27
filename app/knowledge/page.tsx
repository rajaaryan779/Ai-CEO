import { AgentChip } from "@/components/agent-chip";
import Link from "next/link";
import { BookOpen, Lightbulb, FilePlus } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { KIND_LABEL, type DocumentKind } from "@/lib/knowledge/kinds";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { DocumentForm, DeleteDocumentButton, DistillLessonsButton } from "@/components/knowledge-forms";
import { KnowledgeBase } from "@/components/knowledge/knowledge-base";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  await requirePageSession();
  const { edit } = await searchParams;
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [{ data: documents }, { data: lessons }] = await Promise.all([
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
            Documents every agent searches before it plans or acts, and the lessons they&apos;ve learned.
          </p>
        </header>

        <KnowledgeBase
          scope="company"
          title="Company database"
          description="Upload files or paste notes. They are converted to text, chunked, embedded locally and mapped into a knowledge graph that every agent retrieves from."
        />

        {editing && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FilePlus className="size-4 text-muted-foreground" aria-hidden />
                Edit &quot;{editing.title}&quot;
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DocumentForm
                key={editing.id}
                initial={{ id: editing.id, title: editing.title, kind: editing.kind as DocumentKind, body: editing.body }}
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4 text-muted-foreground" aria-hidden />
              Written documents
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
                No written documents. Upload files or paste notes in the company database above.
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

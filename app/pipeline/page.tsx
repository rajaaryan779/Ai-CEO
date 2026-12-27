import { Columns3, Flag, UserPlus, UsersRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { EVIDENCE_NEEDED, LOST_REASONS, nextStage, OPEN_STAGES, STAGE_LABEL, type Stage } from "@/lib/sales/stages";
import { CONSENT_BASES, CONSENT_LABEL } from "@/lib/sales/score";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site-header";
import { RealtimeRefresher } from "@/components/realtime-refresher";
import { AddContactForm, MoveDealForm } from "@/components/pipeline-forms";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

type Contact = { name: string; company: string | null; email: string; fit_score: number | null };
type Deal = {
  id: string;
  stage: Stage;
  value_usd: number;
  lost_reason: string | null;
  evidence: Record<string, string>;
  created_at: string;
  contacts: Contact | null;
};

const usd = (v: number) => `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const plain = (s: string) => s.replaceAll("_", " ");
const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000));
const LOST_OPTIONS = LOST_REASONS.map((r) => ({ value: r, label: plain(r).replace(/^./, (c) => c.toUpperCase()) }));

function DealCard({ deal, since }: { deal: Deal; since: string }) {
  const next = nextStage(deal.stage);
  const days = daysSince(since);
  const c = deal.contacts;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-background/40 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{c?.name ?? "Unknown contact"}</span>
          <span className="truncate text-xs text-muted-foreground">{c?.company ?? c?.email}</span>
        </div>
        {c?.fit_score != null && (
          <Badge variant={c.fit_score >= 60 ? "default" : "outline"} title="Fit and intent score">
            {c.fit_score}
          </Badge>
        )}
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium text-foreground tabular-nums">{usd(deal.value_usd)}</span>
        <span className={days >= 14 ? "text-attention" : ""}>
          {days} day{days === 1 ? "" : "s"} in stage
        </span>
      </div>
      {next && (
        <p className="text-xs text-muted-foreground">
          <span className="text-foreground">Next: {STAGE_LABEL[next]}.</span> Needs: {EVIDENCE_NEEDED[next].toLowerCase()}.
        </p>
      )}
      <details className="group">
        <summary className="cursor-pointer text-xs font-medium text-primary select-none">Move this deal</summary>
        <MoveDealForm dealId={deal.id} next={next && { value: next, label: STAGE_LABEL[next] }} lostReasons={LOST_OPTIONS} />
      </details>
    </li>
  );
}

export default async function PipelinePage() {
  await requirePageSession();
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const [{ data: dealRows }, { data: contactRows }] = await Promise.all([
    supabase
      .from("deals")
      .select("id, stage, value_usd, lost_reason, evidence, created_at, contacts(name, company, email, fit_score)")
      .eq("business_id", business.id)
      .order("value_usd", { ascending: false }),
    supabase
      .from("contacts")
      .select("id, name, company, email, fit_score, consent_basis, deals(id)")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const deals = (dealRows ?? []) as unknown as Deal[];
  const { data: changes } = deals.length
    ? await supabase
        .from("deal_stage_changes")
        .select("deal_id, at")
        .in("deal_id", deals.map((d) => d.id))
        .order("at", { ascending: false })
    : { data: [] };
  // When each deal entered its current stage: its latest stage change.
  const since = new Map<string, string>();
  for (const ch of changes ?? []) if (!since.has(ch.deal_id)) since.set(ch.deal_id, ch.at);

  const open = deals.filter((d) => OPEN_STAGES.includes(d.stage));
  const closed = deals.filter((d) => !OPEN_STAGES.includes(d.stage));
  const noDeal = (contactRows ?? []).filter((c) => !(c.deals as unknown[] | null)?.length);
  const openValue = open.reduce((s, d) => s + Number(d.value_usd), 0);

  return (
    <div className="flex flex-1 flex-col">
      <RealtimeRefresher />
      <SiteHeader paused={business.status === "paused"} current="/pipeline" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Pipeline</h1>
          <p className="text-sm text-muted-foreground">
            Deals move one stage at a time, and only on evidence of what the buyer did. {open.length} open deal
            {open.length === 1 ? "" : "s"} worth {usd(openValue)}.
          </p>
        </header>

        <section aria-label="Open deals by stage" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {OPEN_STAGES.map((stage) => {
            const inStage = open.filter((d) => d.stage === stage);
            return (
              <Card key={stage} className="gap-3 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <Columns3 className="size-3.5 text-muted-foreground" aria-hidden />
                      {STAGE_LABEL[stage]}
                    </span>
                    <Badge variant="secondary">{inStage.length}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  {inStage.length ? (
                    <ul className="flex flex-col gap-3">
                      {inStage.map((d) => (
                        <DealCard key={d.id} deal={d} since={since.get(d.id) ?? d.created_at} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">No deals here.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flag className="size-4 text-muted-foreground" aria-hidden />
              Closed
            </CardTitle>
          </CardHeader>
          <CardContent>
            {closed.length ? (
              <ul className="flex flex-col divide-y text-sm">
                {closed.map((d) => (
                  <li key={d.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="font-medium">{d.contacts?.name}</span>{" "}
                      <span className="text-muted-foreground">{d.contacts?.company}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="tabular-nums">{usd(d.value_usd)}</span>
                      {d.stage === "closed_won" ? (
                        <>
                          <Badge>Won</Badge>
                          {d.evidence.closed_won}
                        </>
                      ) : (
                        <>
                          <Badge variant="outline">Lost</Badge>
                          {plain(d.lost_reason ?? "")}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Won and lost deals appear here.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="size-4 text-muted-foreground" aria-hidden />
              Add a contact
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Every contact needs a consent basis. Bought or scraped lists are never allowed.
            </p>
            <AddContactForm consentBases={CONSENT_BASES.map((b) => ({ value: b, label: CONSENT_LABEL[b] }))} />
          </CardContent>
        </Card>

        {noDeal.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UsersRound className="size-4 text-muted-foreground" aria-hidden />
                Contacts without a deal
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y text-sm">
                {noDeal.map((c) => (
                  <li key={c.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      <span className="font-medium">{c.name}</span>{" "}
                      <span className="text-muted-foreground">{c.company ?? c.email}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {plain(c.consent_basis)}
                      {c.fit_score != null && <Badge variant="outline">Fit {c.fit_score}</Badge>}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

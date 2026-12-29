import Link from "next/link";
import { ShieldCheck, Wallet, ScrollText } from "lucide-react";
import { getSupabase } from "@/lib/supabase/server";
import { parseProfile } from "@/lib/company/profile";
import { ALL_AGENTS, DAILY_COST_CAP_USD, budgetPoliciesFor, budgetsFor, spendCentsInWindow } from "@/lib/policy/budget";
import { CreditCapsPanel, type CreditPolicyRow } from "@/components/credit-caps-panel";
import { BUDGET_AGENTS, SCOPE_GROUPS, scopeLabel } from "@/lib/policy/scopes";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SiteHeader } from "@/components/site-header";
import { AddRuleForm, DeleteRuleButton, GovernanceForm } from "@/components/rules-forms";
import { requirePageSession } from "@/lib/auth/page";

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  await requirePageSession();
  const supabase = getSupabase();
  const { data: business } = await supabase
    .from("businesses")
    .select("id, status, profile, approval_ttl_hours")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return <p className="p-10 text-center text-muted-foreground">No business seeded yet.</p>;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [{ data: rules }, budgets, { data: calls }, creditPolicies] = await Promise.all([
    supabase
      .from("policies")
      .select("id, rule, scope, action, limits, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: true }),
    budgetsFor(business.id),
    supabase
      .from("events")
      .select("agent, payload")
      .eq("type", "llm_call")
      .gte("created_at", startOfToday.toISOString()),
    budgetPoliciesFor(business.id),
  ]);

  const creditRows: CreditPolicyRow[] = await Promise.all(
    creditPolicies.map(async (p) => ({
      ...p,
      observed_cents: await spendCentsInWindow(business.id, p.window_kind, p.scope_type, p.scope_id),
    })),
  );

  const spentToday = (agent: string) =>
    (calls ?? [])
      .filter((c) => c.agent === agent)
      .reduce((sum, c) => sum + Number((c.payload as { cost_usd?: number }).cost_usd ?? 0), 0);
  const totalToday = (calls ?? []).reduce((sum, c) => sum + Number((c.payload as { cost_usd?: number }).cost_usd ?? 0), 0);
  const dailyCap = budgets.find((b) => b.agent === ALL_AGENTS)?.daily_usd ?? DAILY_COST_CAP_USD;

  const profile = parseProfile(business.profile);
  const redLines = (profile.ok ? (profile.profile.red_lines ?? "") : "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\s]+/, "").trim())
    .filter(Boolean);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader paused={business.status === "paused"} current="/rules" />

      <div data-page className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold">Rules</h1>
          <p className="text-sm text-muted-foreground">
            Hard limits the system checks before any agent acts. A block beats an approval, and deleting data is
            always blocked. Model spend today: ${totalToday.toFixed(2)} of ${dailyCap}.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden />
              Action rules
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule</TableHead>
                  <TableHead>Applies to</TableHead>
                  <TableHead>Effect</TableHead>
                  <TableHead>Only when</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rules ?? []).map((r) => {
                  const max =
                    (r.limits as {
                      max_amount_usd?: number;
                      max_recipients_per_day?: number;
                      banned_phrases?: string[];
                    } | null) ?? {};
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="max-w-xs min-w-48 whitespace-normal">{r.rule}</TableCell>
                      <TableCell className="text-muted-foreground">{scopeLabel(r.scope)}</TableCell>
                      <TableCell>
                        {r.action === "deny" ? (
                          <Badge variant="destructive">Blocked</Badge>
                        ) : r.action === "require_approval" ? (
                          <Badge variant="outline" className="border-transparent bg-attention-soft text-attention">
                            Needs approval
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Allowed</Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs whitespace-normal font-mono text-sm">
                        {max.max_amount_usd !== undefined
                          ? `over $${max.max_amount_usd}`
                          : max.max_recipients_per_day !== undefined
                            ? `over ${max.max_recipients_per_day} recipients`
                            : max.banned_phrases?.length
                              ? `says: ${max.banned_phrases.join(", ")}`
                              : "always"}
                      </TableCell>
                      <TableCell className="text-right">
                        <DeleteRuleButton id={r.id} rule={r.rule} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="border-t pt-4">
              <AddRuleForm groups={SCOPE_GROUPS} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4 text-muted-foreground" aria-hidden />
              Budgets and approval time limit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GovernanceForm
              dailyCap={dailyCap}
              ttlHours={Number(business.approval_ttl_hours)}
              agents={BUDGET_AGENTS.map((a) => ({
                ...a,
                budget: budgets.find((b) => b.agent === a.id)?.daily_usd ?? null,
                spentToday: spentToday(a.id),
              }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4 text-primary" aria-hidden />
              Credit &amp; Spend Caps (ACEO, Departments &amp; Bots)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CreditCapsPanel policies={creditRows} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="size-4 text-muted-foreground" aria-hidden />
              Red lines (in every agent&apos;s instructions)
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {redLines.length ? (
              <ul className="list-disc pl-5">
                {redLines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No red lines yet.</p>
            )}
            <p className="text-muted-foreground">
              Agents read these before every plan and action, but they&apos;re guidance, not a guarantee. For a hard
              stop, add a matching rule above. Edit red lines on the{" "}
              <Link href="/company" className="font-medium text-primary underline-offset-4 hover:underline">
                Company page
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

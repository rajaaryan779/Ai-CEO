import Link from "next/link";
import { Coins } from "lucide-react";
import { agentLabel } from "@/lib/agents/colors";
import { formatTokens, type UsageRow } from "@/lib/agents/usage";
import { AgentChip } from "@/components/agent-chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const USAGE_PERIODS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "all", label: "All time" },
] as const;
export type UsagePeriod = (typeof USAGE_PERIODS)[number]["key"];

// AI usage per agent: calls, tokens by kind, and dollars, for one period.
export function UsageTable({
  rows,
  totals,
  period,
  basePath,
}: {
  rows: UsageRow[];
  totals: UsageRow;
  period: UsagePeriod;
  basePath: string;
}) {
  const money = (n: number) => `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`;
  const cacheShare = totals.total ? Math.round(((totals.cacheWrite + totals.cacheRead) / totals.total) * 100) : 0;

  return (
    <Card id="usage" className="scroll-mt-24">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Coins className="size-4 text-muted-foreground" aria-hidden />
          AI usage: tokens and cost
        </CardTitle>
        <nav aria-label="Usage period" className="flex gap-1 rounded-lg border border-border p-0.5 text-sm">
          {USAGE_PERIODS.map((p) => (
            <Link
              key={p.key}
              href={`${basePath}?usage=${p.key}#usage`}
              aria-current={period === p.key ? "page" : undefined}
              className={
                "rounded-md px-2.5 py-1 transition-colors duration-150 " +
                (period === p.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")
              }
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {totals.calls === 0
            ? "No AI calls in this period."
            : `${totals.calls} AI call${totals.calls === 1 ? "" : "s"} used ${formatTokens(totals.total)} tokens and cost ${money(totals.cost)}.` +
              (cacheShare
                ? ` ${cacheShare}% of the tokens are cache: mostly the Claude tool loading its own instructions on every call, which disappears once agents call the Claude API directly.`
                : "")}
        </p>
        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead className="text-right">Calls</TableHead>
                  <TableHead className="text-right">Input</TableHead>
                  <TableHead className="text-right">Output</TableHead>
                  <TableHead className="text-right">Cache write</TableHead>
                  <TableHead className="text-right">Cache read</TableHead>
                  <TableHead className="text-right">Total tokens</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.agent}>
                    <TableCell>
                      <span className="flex flex-col">
                        <AgentChip agent={r.agent} name={r.agent === "system" ? "System" : undefined} />
                        {r.models.length > 0 && <span className="text-xs text-muted-foreground">{r.models.join(", ")}</span>}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.calls}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatTokens(r.input)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatTokens(r.output)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatTokens(r.cacheWrite)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatTokens(r.cacheRead)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {r.untracked === r.calls ? <span className="text-muted-foreground">not recorded</span> : formatTokens(r.total)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{money(r.cost)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2">
                  <TableCell className="font-semibold">All agents</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{totals.calls}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatTokens(totals.input)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatTokens(totals.output)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatTokens(totals.cacheWrite)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatTokens(totals.cacheRead)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatTokens(totals.total)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(totals.cost)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
        {totals.untracked > 0 && (
          <p className="text-xs text-muted-foreground">
            {totals.untracked} older call{totals.untracked === 1 ? "" : "s"} from before token tracking started only recorded the
            dollar cost, so their tokens show as not recorded.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Input is what the agent sends; output is what the model writes; cache write and cache read are instructions
          stored and reused between calls. {agentLabel("ceo")} and the executives write reports, so they appear here even
          without tasks.
        </p>
      </CardContent>
    </Card>
  );
}

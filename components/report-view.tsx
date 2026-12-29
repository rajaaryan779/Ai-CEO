import { Fragment, type ReactNode } from "react";

// Shows the Markdown our tools write: headings, lists, tables, code, bold and links.
// Builds React elements only, so text read from other websites can never become HTML.

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s|)"<>]+)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**") && part.length > 4) return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.length > 2) return <code key={i} className="rounded bg-muted px-1 font-mono text-xs">{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    const href = link?.[2] ?? (/^https?:\/\//.test(part) ? part.replace(/[.,;:]+$/, "") : null);
    if (href) {
      return (
        <Fragment key={i}>
          <a href={href} target="_blank" rel="noreferrer noopener" className="break-all text-foreground underline decoration-muted-foreground/50 underline-offset-2 hover:decoration-primary">{link?.[1] ?? href}</a>
          {link ? "" : part.slice(href.length)}
        </Fragment>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

export function ReportView({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      i++;
      out.push(<pre key={i} tabIndex={0} className="max-h-96 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap break-all">{code.join("\n")}</pre>);
      continue;
    }
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (heading) {
      i++;
      out.push(heading[1].length <= 2
        ? <h3 key={i} className="mt-3 text-base font-semibold text-foreground first:mt-0">{inline(heading[2])}</h3>
        : <h4 key={i} className="mt-2 text-sm font-semibold text-foreground">{inline(heading[2])}</h4>);
      continue;
    }
    if (line.trim().startsWith("|") && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(cells(lines[i]));
      out.push(
        <div key={i} tabIndex={0} className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 text-muted-foreground"><tr>{head.map((h, n) => <th key={n} className="px-3 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, n) => <tr key={n} className="border-t border-border">{r.map((c, m) => <td key={m} className="min-w-16 max-w-96 px-3 py-2 align-top tabular-nums">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    const item = /^\s*(?:([-*•])|(\d+)\.) (.*)$/;
    if (item.test(line)) {
      const first = item.exec(line)?.[2];
      const ordered = Boolean(first);
      const items: string[] = [];
      for (; i < lines.length && item.test(lines[i]) && Boolean(item.exec(lines[i])?.[2]) === ordered; i++) items.push(item.exec(lines[i])![3]);
      const List = ordered ? "ol" : "ul";
      out.push(<List key={i} start={first ? Number(first) : undefined} className={`flex flex-col gap-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>{items.map((t, n) => <li key={n}>{inline(t)}</li>)}</List>);
      continue;
    }
    if (/^-{3,}$/.test(line.trim())) { i++; out.push(<hr key={i} className="border-border" />); continue; }
    i++;
    out.push(<p key={i}>{inline(line.replace(/^> /, ""))}</p>);
  }
  return <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{out}</div>;
}

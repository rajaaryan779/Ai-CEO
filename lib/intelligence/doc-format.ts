// The formats a report can be given in. Markdown is what agents write and store; the
// others are made only when someone asks for one by name. Pure (doc-format.check.mjs).
export type DocFormat = "md" | "html" | "word" | "json";
export const DOC_EXTENSION: Record<DocFormat, string> = { md: "md", html: "html", word: "doc", json: "json" };
export const DOC_LABEL: Record<DocFormat, string> = { md: "Markdown", html: "HTML", word: "Word", json: "JSON data" };

// Anything missing or unknown is Markdown.
export function docFormat(v: unknown): DocFormat {
  const s = typeof v === "string" ? v.trim().toLowerCase().replace(/^\./, "") : "";
  if (/^(word|docx?|ms ?word|microsoft word)$/.test(s)) return "word";
  if (/^(html?|web ?page)$/.test(s)) return "html";
  return s === "json" ? "json" : "md";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Same Markdown as components/report-view.tsx. Everything is escaped, and only http(s) links
// are made, because reports quote text from other websites.
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s|)"<>]+)/g;
const inline = (text: string) =>
  text
    .split(INLINE)
    .map((part) => {
      if (part.startsWith("**") && part.length > 4) return `<strong>${esc(part.slice(2, -2))}</strong>`;
      if (part.startsWith("`") && part.length > 2) return `<code>${esc(part.slice(1, -1))}</code>`;
      const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
      if (link) return `<a href="${esc(link[2])}">${esc(link[1])}</a>`;
      if (!/^https?:\/\//.test(part)) return esc(part);
      const href = part.replace(/[.,;:]+$/, "");
      return `<a href="${esc(href)}">${esc(href)}</a>${esc(part.slice(href.length))}`;
    })
    .join("");
const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

export function markdownToHtml(title: string, md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  const item = /^\s*(?:([-*•])|\d+\.) (.*)$/;
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const heading = /^(#{1,6}) (.+)$/.exec(line);
    if (!line.trim()) i++;
    else if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      i++;
      out.push(`<pre>${esc(code.join("\n"))}</pre>`);
    } else if (heading) {
      const n = heading[1].length;
      out.push(`<h${n}>${inline(heading[2])}</h${n}>`);
      i++;
    } else if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) {
      out.push("<hr>");
      i++;
    } else if (line.trim().startsWith("|") && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const rows: string[] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(`<tr>${cells(lines[i]).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`);
      out.push(`<table border="1" cellspacing="0" cellpadding="6"><thead><tr>${cells(line).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`);
    } else if (item.test(line)) {
      const bullet = Boolean(item.exec(line)![1]);
      const items: string[] = [];
      for (let m; i < lines.length && (m = item.exec(lines[i])) && Boolean(m[1]) === bullet; i++) items.push(`<li>${inline(m[2])}</li>`);
      out.push(bullet ? `<ul>${items.join("")}</ul>` : `<ol>${items.join("")}</ol>`);
    } else {
      out.push(`<p>${inline(line)}</p>`);
      i++;
    }
  }
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>
  body { font-family: "Segoe UI", Calibri, Arial, sans-serif; max-width: 860px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #18181b; }
  h1 { border-bottom: 2px solid #dc2626; padding-bottom: 8px; }
  h2 { margin-top: 28px; color: #b91c1c; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th { background: #f4f4f5; text-align: left; }
  pre { background: #f4f4f5; padding: 12px; white-space: pre-wrap; }
</style>
</head>
<body>
${out.join("\n")}
</body>
</html>`;
}

// Word opens an HTML page saved as .doc and keeps its headings, lists and tables.
export const renderDocument = (title: string, markdown: string, format: DocFormat): string => (format === "html" || format === "word" ? markdownToHtml(title, markdown) : markdown);

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { isServerless } from "../jobs/secret.ts";

export type DeliverableFile = {
  filename: string;
  format: "md" | "html" | "doc" | "json";
  path: string;
  download_url: string;
  size_bytes: number;
  // Set for files listed from disk.
  modified_at?: string;
};

// Hosted, only the temporary folder can be written, so report files don't last there.
const DELIVERABLES_DIR = isServerless() ? path.join(os.tmpdir(), "ai-ceo-deliverables") : path.join(process.cwd(), ".local-data", "deliverables");

function safeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "report";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function markdownToSimpleHtml(title: string, md: string): string {
  const lines = md.split(/\r?\n/);
  const body = lines
    .map((line) => {
      if (line.startsWith("### ")) return `<h3>${escapeHtml(line.slice(4))}</h3>`;
      if (line.startsWith("## ")) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith("# ")) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith("- ")) return `<li>${escapeHtml(line.slice(2))}</li>`;
      if (!line.trim()) return "<br/>";
      return `<p>${escapeHtml(line)}</p>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 860px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #18181b; }
  h1 { border-bottom: 2px solid #dc2626; padding-bottom: 8px; }
  h2 { margin-top: 28px; color: #b91c1c; }
  h3 { margin-top: 18px; }
  li { margin: 4px 0 4px 20px; }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

export function saveDeliverableFiles(opts: {
  slug: string;
  title: string;
  markdown: string;
  jsonData?: unknown;
}): DeliverableFile[] {
  fs.mkdirSync(DELIVERABLES_DIR, { recursive: true });
  const base = `${safeSlug(opts.slug)}-${Date.now()}`;
  const html = markdownToSimpleHtml(opts.title, opts.markdown);

  const specs: Array<{ filename: string; format: DeliverableFile["format"]; content: string }> = [
    { filename: `${base}.md`, format: "md", content: opts.markdown },
    { filename: `${base}.html`, format: "html", content: html },
    { filename: `${base}.doc`, format: "doc", content: html },
  ];
  if (opts.jsonData !== undefined) {
    specs.push({ filename: `${base}.json`, format: "json", content: JSON.stringify(opts.jsonData, null, 2) });
  }

  return specs.map((spec) => {
    const fullPath = path.join(DELIVERABLES_DIR, spec.filename);
    fs.writeFileSync(fullPath, spec.content, "utf8");
    return {
      filename: spec.filename,
      format: spec.format,
      path: fullPath,
      download_url: `/api/marketing/deliverables?file=${encodeURIComponent(spec.filename)}`,
      size_bytes: Buffer.byteLength(spec.content, "utf8"),
    };
  });
}

export function listDeliverables(): DeliverableFile[] {
  if (!fs.existsSync(DELIVERABLES_DIR)) return [];
  return fs
    .readdirSync(DELIVERABLES_DIR)
    .filter((f) => /\.(md|html|doc|json)$/i.test(f))
    .map((filename) => {
      const fullPath = path.join(DELIVERABLES_DIR, filename);
      const stat = fs.statSync(fullPath);
      const ext = path.extname(filename).slice(1).toLowerCase() as DeliverableFile["format"];
      return {
        filename,
        format: ext,
        path: fullPath,
        download_url: `/api/marketing/deliverables?file=${encodeURIComponent(filename)}`,
        size_bytes: stat.size,
        modified_at: stat.mtime.toISOString(),
      };
    })
    // Newest first, so "latest deliverables" really are the latest.
    .sort((a, b) => b.modified_at.localeCompare(a.modified_at));
}

export function readDeliverableFile(filename: string): { filename: string; content: Buffer; contentType: string } | null {
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return null;
  const fullPath = path.join(DELIVERABLES_DIR, safeName);
  if (!fs.existsSync(fullPath)) return null;

  const ext = path.extname(safeName).toLowerCase();
  const contentType =
    ext === ".html"
      ? "text/html; charset=utf-8"
      : ext === ".doc"
        ? "application/msword; charset=utf-8"
        : ext === ".json"
          ? "application/json; charset=utf-8"
          : "text/markdown; charset=utf-8";

  return { filename: safeName, content: fs.readFileSync(fullPath), contentType };
}

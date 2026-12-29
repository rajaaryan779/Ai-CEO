import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { isServerless } from "../jobs/secret.ts";
import { DOC_EXTENSION, docFormat, renderDocument, type DocFormat } from "./doc-format.ts";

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

const downloadUrl = (filename: string) => `/api/marketing/deliverables?file=${encodeURIComponent(filename)}`;

// Saves one file: Markdown, unless the founder named another format.
export function saveDeliverableFile(opts: { slug: string; title: string; markdown: string; jsonData?: unknown; format?: unknown }): DeliverableFile {
  const asked = docFormat(opts.format);
  const format: DocFormat = asked === "json" && opts.jsonData === undefined ? "md" : asked;
  const content = format === "json" ? JSON.stringify(opts.jsonData, null, 2) : renderDocument(opts.title, opts.markdown, format);
  fs.mkdirSync(DELIVERABLES_DIR, { recursive: true });
  const ext = DOC_EXTENSION[format];
  const filename = `${safeSlug(opts.slug)}-${Date.now()}.${ext}`;
  const fullPath = path.join(DELIVERABLES_DIR, filename);
  fs.writeFileSync(fullPath, content, "utf8");
  return { filename, format: ext as DeliverableFile["format"], path: fullPath, download_url: downloadUrl(filename), size_bytes: Buffer.byteLength(content, "utf8") };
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
        download_url: downloadUrl(filename),
        size_bytes: stat.size,
        modified_at: stat.mtime.toISOString(),
      };
    })
    // Newest first, so "latest deliverables" really are the latest.
    .sort((a, b) => b.modified_at.localeCompare(a.modified_at));
}

export const CONTENT_TYPE: Record<string, string> = {
  html: "text/html; charset=utf-8",
  doc: "application/msword; charset=utf-8",
  json: "application/json; charset=utf-8",
  md: "text/markdown; charset=utf-8",
};

// as: give a stored Markdown file in another format, without saving a copy.
export function readDeliverableFile(filename: string, as?: unknown): { filename: string; content: Buffer; contentType: string } | null {
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return null;
  const fullPath = path.join(DELIVERABLES_DIR, safeName);
  if (!fs.existsSync(fullPath)) return null;
  const content = fs.readFileSync(fullPath);
  const ext = path.extname(safeName).slice(1).toLowerCase();
  const format = docFormat(as);
  if (ext === "md" && (format === "word" || format === "html")) {
    const text = content.toString("utf8");
    const base = safeName.slice(0, -3);
    return { filename: `${base}.${DOC_EXTENSION[format]}`, content: Buffer.from(renderDocument(/^# (.+)$/m.exec(text)?.[1] ?? base, text, format)), contentType: CONTENT_TYPE[DOC_EXTENSION[format]] };
  }
  return { filename: safeName, content, contentType: CONTENT_TYPE[ext] ?? CONTENT_TYPE.md };
}

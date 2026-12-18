// Text extraction for uploaded knowledge files: PDF (unpdf), DOCX (mammoth),
// HTML (readability on linkedom), and plain text formats.
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";

export type SourceType = "pdf" | "docx" | "html" | "md" | "txt" | "csv" | "json" | "manual" | "agent";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_TEXT_CHARS = 1_000_000;

const BY_EXT: Record<string, SourceType> = {
  pdf: "pdf",
  docx: "docx",
  html: "html",
  htm: "html",
  md: "md",
  markdown: "md",
  txt: "txt",
  csv: "csv",
  json: "json",
};

const BY_MIME: Record<string, SourceType> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/html": "html",
  "text/markdown": "md",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/json": "json",
};

export function sourceTypeFor(fileName: string, mimeType?: string | null): SourceType | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  return BY_EXT[ext] ?? BY_MIME[(mimeType ?? "").split(";")[0].trim().toLowerCase()] ?? null;
}

export function tidyText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Readable text from HTML: main content via Readability (falls back to the
// body), headings kept as markdown "#" lines and blocks as paragraphs.
export function htmlToText(html: string): string {
  let content = html;
  try {
    const { document } = parseHTML(html);
    const article = new Readability(document as unknown as Document, { charThreshold: 200 }).parse();
    if (article?.content && (article.textContent ?? "").trim().length > 200) content = article.content;
  } catch {
    // unusual markup: use the whole page
  }
  const marked = content
    .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([1-6])[^>]*>/gi, (_m, n: string) => `\n\n${"#".repeat(Number(n))} `)
    .replace(/<\/(p|div|section|article|h[1-6]|li|tr|table|ul|ol|blockquote|pre)>/gi, "$&\n\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const { document } = parseHTML(`<!doctype html><html><body>${marked}</body></html>`);
  return tidyText(document.body?.textContent ?? "");
}

export async function extractText({
  buffer,
  fileName,
  mimeType,
}: {
  buffer: Buffer | Uint8Array;
  fileName: string;
  mimeType?: string | null;
}): Promise<{ text: string; sourceType: SourceType }> {
  const sourceType = sourceTypeFor(fileName, mimeType);
  if (!sourceType) {
    throw new Error(`unsupported file type for "${fileName}" (use pdf, docx, html, md, txt, csv or json)`);
  }
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error(`"${fileName}" is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB`);
  }
  const bytes = Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  let text: string;
  if (sourceType === "pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    text = (await pdfText(pdf, { mergePages: true })).text;
  } else if (sourceType === "docx") {
    const mammoth = await import("mammoth");
    text = (await (mammoth.default ?? mammoth).extractRawText({ buffer: bytes })).value;
  } else if (sourceType === "html") {
    text = htmlToText(bytes.toString("utf8"));
  } else {
    text = bytes.toString("utf8").replace(/^﻿/, "");
  }

  text = tidyText(text);
  if (!text) throw new Error(`no text found in "${fileName}"${sourceType === "pdf" ? " (scanned PDFs need OCR first)" : ""}`);
  if (text.length > MAX_TEXT_CHARS) text = text.slice(0, MAX_TEXT_CHARS);
  return { text, sourceType };
}

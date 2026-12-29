// An approved article, ready to paste into any website (Medium, a guest blog, ...).
// Relative import only, so copy-article.check.mjs can run this file directly.
import { htmlToText } from "./seo.ts";

export type CopyArticle = {
  title: string;
  html: string;
  text: string;
  seo_title: string;
  meta_description: string;
  slug: string;
  file: string;
  file_name: string;
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function copyArticle(item: { title: string; body: string; seo: unknown }): CopyArticle {
  const seo = (item.seo ?? {}) as Record<string, unknown>;
  const str = (key: string) => (typeof seo[key] === "string" ? (seo[key] as string) : "");
  // Editors on other sites show code and hidden notes as plain text.
  const html = item.body
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();
  const seo_title = str("seo_title") || item.title;
  const slug = str("slug");
  const file =
    `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${escapeHtml(seo_title)}</title>\n` +
    `<meta name="description" content="${escapeHtml(str("meta_description"))}">\n</head>\n<body>\n` +
    `<h1>${escapeHtml(item.title)}</h1>\n${html}\n</body>\n</html>\n`;
  return {
    title: item.title,
    html,
    text: htmlToText(html),
    seo_title,
    meta_description: str("meta_description"),
    slug,
    file,
    file_name: /^[\p{L}\p{N}_-]+$/u.test(slug) ? `${slug}.html` : "article.html",
  };
}

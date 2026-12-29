"use client";

import { useState } from "react";
import { Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CopyArticle } from "@/lib/marketing/copy-article";

export type CopyRow = CopyArticle & { id: string; live_url: string | null };

function Row({ a }: { a: CopyRow }) {
  const [note, setNote] = useState("");

  async function copy(what: string, write: () => Promise<void>) {
    try {
      await write();
      setNote(`${what} copied.`);
    } catch {
      setNote("Your browser blocked copying. Use Download instead.");
    }
  }

  const copyArticle = () =>
    copy("Article", () =>
      // Both versions: editors take the formatted one, plain text boxes the other.
      navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([a.html], { type: "text/html" }),
          "text/plain": new Blob([a.text], { type: "text/plain" }),
        }),
      ]),
    );

  function download() {
    const url = URL.createObjectURL(new Blob([a.file], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = a.file_name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote("Downloaded.");
  }

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-medium">{a.title}</span>
        <span className="text-xs text-muted-foreground">
          SEO title: {a.seo_title}
          {a.meta_description && ` · Description: ${a.meta_description}`}
        </span>
        {a.live_url && (
          <span className="text-xs break-words text-attention">
            Already live at{" "}
            <a href={a.live_url} className="underline underline-offset-4" target="_blank" rel="noreferrer">
              {a.live_url}
            </a>
            . A full copy elsewhere can compete with it in Google; a short version that links to it is safer.
          </span>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-1 sm:items-end">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => copy("Title", () => navigator.clipboard.writeText(a.title))}>
            Copy title
          </Button>
          <Button size="sm" onClick={copyArticle}>
            <Copy aria-hidden /> Copy article
          </Button>
          <Button size="sm" variant="outline" onClick={download}>
            <Download aria-hidden /> Download
          </Button>
        </div>
        <span role="status" className="min-h-4 text-xs text-muted-foreground">
          {note}
        </span>
      </div>
    </li>
  );
}

export function CopyArticleList({ articles }: { articles: CopyRow[] }) {
  return (
    <ul className="flex flex-col divide-y text-sm">
      {articles.map((a) => (
        <Row key={a.id} a={a} />
      ))}
    </ul>
  );
}

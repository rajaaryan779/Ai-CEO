"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const textareaClass =
  "min-h-40 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function DraftActions({
  id,
  body,
  openings,
  editable,
  measurable,
  published,
}: {
  id: string;
  body: string;
  openings: string[];
  editable: boolean;
  measurable: boolean;
  published: boolean;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<"edit" | "result" | null>(null);
  const [text, setText] = useState(body);
  const [postedAt, setPostedAt] = useState("");
  const [views, setViews] = useState("");
  const [interactions, setInteractions] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function send(url: string, method: "PATCH" | "POST", payload: unknown, done: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = (await res.json().catch(() => ({}))) as { error?: string; problems?: string[] };
      if (!res.ok) return setNotice(json.error ?? "That did not work. Try again.");
      setPanel(null);
      setNotice(json.problems?.length ? `Saved, but it still needs an edit: ${json.problems.join("; ")}` : done);
      router.refresh();
    } catch {
      setNotice("That did not work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  const edit = (payload: { body: string } | { opening: string }) => send(`/api/marketing/drafts/${id}`, "PATCH", payload, "Saved.");

  if (!editable && !measurable) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      {editable && openings.length > 1 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Opening line</legend>
          {openings.map((opening) => (
            <label key={opening} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name={`opening-${id}`}
                className="mt-1 accent-primary"
                checked={body.startsWith(opening)}
                disabled={busy}
                onChange={() => edit({ opening })}
              />
              {opening}
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-wrap gap-2">
        {editable && (
          <Button size="sm" variant="outline" onClick={() => { setText(body); setPanel(panel === "edit" ? null : "edit"); }}>
            Edit text
          </Button>
        )}
        {measurable && (
          <Button size="sm" variant="outline" onClick={() => setPanel(panel === "result" ? null : "result")}>
            Record results
          </Button>
        )}
      </div>

      {panel === "edit" && (
        <div className="flex flex-col gap-2">
          <textarea aria-label="Draft text" className={textareaClass} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="text-xs text-muted-foreground">The writer learns from your changes. An edited draft needs approval again.</p>
          <Button size="sm" className="self-start" disabled={busy || !text.trim()} onClick={() => edit({ body: text })}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      )}

      {panel === "result" && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(
              `/api/marketing/drafts/${id}/result`,
              "POST",
              { posted_at: postedAt || undefined, views: views === "" ? null : Number(views), interactions: Number(interactions) },
              "Results saved.",
            );
          }}
        >
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              {published ? "Posted at (only to correct it)" : "Posted at"}
              <Input type="datetime-local" value={postedAt} onChange={(e) => setPostedAt(e.target.value)} required={!published} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Views (optional)
              <Input type="number" min={0} step={1} value={views} onChange={(e) => setViews(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Likes, comments, shares and clicks
              <Input type="number" min={0} step={1} value={interactions} onChange={(e) => setInteractions(e.target.value)} required />
            </label>
          </div>
          {!published && <p className="text-xs text-muted-foreground">This marks the post as published. Record only what really went out.</p>}
          <Button type="submit" size="sm" className="self-start" disabled={busy}>
            {busy ? "Saving…" : "Save results"}
          </Button>
        </form>
      )}

      {notice && <p role="status" className="text-sm">{notice}</p>}
    </div>
  );
}

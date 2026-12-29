"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const FIELD = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary";

export function DraftEditor({ id, title, body, isHtml }: { id: string; title: string; body: string; isHtml: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    return (
      <Button size="sm" variant="outline" className="self-start" onClick={() => setDraft({ title, body })}>
        Edit
      </Button>
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/marketing/drafts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not save the draft.");
      setDraft(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input className={FIELD} value={draft.title} maxLength={500} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {isHtml ? "Text (HTML)" : "Text"}
        <textarea className={FIELD} rows={16} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
      </label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={saving || !draft.title.trim() || !draft.body.trim()} onClick={save}>
          {saving ? "Saving..." : "Save"}
        </Button>
        <Button size="sm" variant="ghost" disabled={saving} onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

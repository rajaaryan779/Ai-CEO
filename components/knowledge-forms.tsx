"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOCUMENT_KINDS, KIND_LABEL, MESSAGING_TEMPLATE, type DocumentKind } from "@/lib/knowledge/kinds";

type Status = { kind: "ok" | "error"; text: string } | null;

const fieldClass =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "something went wrong");
  return json;
}

function StatusLine({ status }: { status: Status }) {
  return (
    <p
      aria-live="polite"
      className={"text-sm " + (status?.kind === "error" ? "text-destructive" : "text-success")}
    >
      {status?.text}
    </p>
  );
}

export function DocumentForm({ initial }: { initial?: { id: string; title: string; kind: DocumentKind; body: string } }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [kind, setKind] = useState<DocumentKind>(initial?.kind ?? "sop");
  const [body, setBody] = useState(initial?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function loadFile(file: File | undefined) {
    if (!file) return;
    setBody(await file.text());
    if (!title) setTitle(file.name.replace(/\.(md|txt|markdown)$/i, ""));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await send("/api/documents", initial ? "PUT" : "POST", { ...(initial && { id: initial.id }), title, kind, body });
      if (initial) {
        router.push("/knowledge");
      } else {
        setTitle("");
        setBody("");
        setStatus({ kind: "ok", text: "Added. Agents will search it from their next task." });
      }
      router.refresh();
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="doc-title">Title</Label>
          <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="doc-kind">Type</Label>
          <select
            id="doc-kind"
            className={`h-8 ${fieldClass} py-0`}
            value={kind}
            onChange={(e) => {
              const next = e.target.value as DocumentKind;
              setKind(next);
              if (next === "messaging" && !body.trim()) setBody(MESSAGING_TEMPLATE);
            }}
          >
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="doc-body">Content</Label>
        <textarea
          id="doc-body"
          className={`min-h-40 ${fieldClass}`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Paste the document here, or load a .md or .txt file below"
          required
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="doc-file">Or load a text file</Label>
        <Input id="doc-file" type="file" accept=".md,.txt,.markdown,text/plain,text/markdown" onChange={(e) => loadFile(e.target.files?.[0])} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : initial ? "Save changes" : "Add document"}
        </Button>
        {initial && (
          <Link href="/knowledge" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Cancel
          </Link>
        )}
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function DeleteDocumentButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function remove() {
    if (!window.confirm(`Delete "${title}"? Agents will stop using it.`)) return;
    setPending(true);
    try {
      await send(`/api/documents?id=${encodeURIComponent(id)}`, "DELETE");
      router.refresh();
    } catch {
      setPending(false);
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 border-destructive px-2 text-xs text-destructive hover:bg-destructive/10"
      onClick={remove}
      disabled={pending}
      aria-label={`Delete ${title}`}
    >
      {pending ? "Deleting…" : "Delete"}
    </Button>
  );
}

export function DistillLessonsButton() {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function run() {
    setPending(true);
    setStatus(null);
    try {
      await send("/api/lessons/distill", "POST");
      setStatus({ kind: "ok", text: "Started. New lessons appear here in about a minute." });
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <StatusLine status={status} />
      <Button size="sm" onClick={run} disabled={pending}>
        {pending ? "Starting…" : "Distill lessons"}
      </Button>
    </div>
  );
}

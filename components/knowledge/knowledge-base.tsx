"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Database, FileUp, Loader2, Network, RefreshCw, Search, StickyNote, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Scope = "company" | "department" | "agent";
type IndexStatus = "pending" | "indexing" | "indexed" | "failed";

type KbDocument = {
  id: string;
  title: string;
  kind: string;
  scope_key: string;
  source_type: string;
  file_name: string | null;
  size_bytes: number | null;
  index_status: IndexStatus;
  index_error: string | null;
  chunk_count: number;
  entity_count: number;
  created_at: string;
  updated_at: string;
};

type Stats = { documents: number; chunks: number; entities: number; relations: number };

type SearchChunk = {
  id?: string;
  document_id?: string;
  title?: string;
  scope_key?: string;
  scope?: string;
  snippet?: string;
  content?: string;
  score?: number;
};
type GraphEntity = { id: string; name: string; entity_type?: string; description?: string; mention_count?: number };
type GraphRelation = {
  source_entity_id?: string;
  target_entity_id?: string;
  source?: string;
  target?: string;
  source_name?: string;
  target_name?: string;
  relation: string;
  weight?: number;
};
type SearchResult = { chunks: SearchChunk[]; entities: GraphEntity[]; relations: GraphRelation[] };

const ACCEPT = ".pdf,.docx,.html,.htm,.md,.markdown,.txt,.csv,.json";
const MAX_BYTES = 20 * 1024 * 1024;
const KINDS = ["other", "sop", "playbook", "faq", "policy", "pricing", "brand", "messaging"] as const;

const fieldClass =
  "rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary";

function formatBytes(n: number | null) {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// Read a JSON response; turn non-JSON or error bodies (e.g. 404 while the backend is missing) into a readable message.
async function readJson<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json && typeof json.error === "string" ? json.error : null;
    throw new Error(msg ?? (res.status === 404 ? "Knowledge API not available yet (HTTP 404)." : `Request failed (HTTP ${res.status}).`));
  }
  return (json ?? {}) as T;
}

function StatusBadge({ doc }: { doc: KbDocument }) {
  const s = doc.index_status;
  if (s === "failed") {
    return (
      <Badge variant="destructive" title={doc.index_error ?? "Indexing failed"}>
        failed
      </Badge>
    );
  }
  if (s === "indexed") return <Badge className="bg-success/10 text-success">indexed</Badge>;
  return (
    <Badge variant="secondary" className="gap-1">
      <Loader2 className="animate-spin" aria-hidden />
      {s}
    </Badge>
  );
}

export function KnowledgeBase({
  scope,
  department,
  agentKey,
  title,
  description,
}: {
  scope: Scope;
  department?: string;
  agentKey?: string;
  title: string;
  description?: string;
}) {
  const [docs, setDocs] = useState<KbDocument[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [mode, setMode] = useState<"files" | "text">("files");
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<string>("other");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [graphOpen, setGraphOpen] = useState(false);
  const [graph, setGraph] = useState<{ entities: GraphEntity[]; relations: GraphRelation[] } | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);

  const idPrefix = `kb-${scope}-${(agentKey ?? department ?? "company").replace(/[^a-z0-9]/gi, "-")}`;
  const scopeKey = scope === "company" ? "company" : scope === "department" ? `dept:${department}` : `agent:${agentKey}`;

  // Fields that tell the backend which knowledge base a write belongs to.
  const scopeFields = useCallback(() => {
    const f: Record<string, string> = { scope };
    if (scope === "department" && department) f.department = department;
    if (scope === "agent" && agentKey) f.agent_key = agentKey;
    return f;
  }, [scope, department, agentKey]);

  const loadDocs = useCallback(async () => {
    try {
      const qs = new URLSearchParams(scopeFields());
      const json = await readJson<{ documents?: KbDocument[]; stats?: Stats }>(
        await fetch(`/api/knowledge/documents?${qs}`, { cache: "no-store" }),
      );
      setDocs(json.documents ?? []);
      setStats(json.stats ?? null);
      setListError(null);
    } catch (err) {
      setListError((err as Error).message);
    } finally {
      setLoaded(true);
    }
  }, [scopeFields]);

  useEffect(() => {
    // Initial fetch from an external API; state is set after the await resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDocs();
  }, [loadDocs]);

  // Graph extraction runs after upload, so keep refreshing while anything is still in flight.
  const inFlight = docs.some((d) => d.index_status === "pending" || d.index_status === "indexing");
  useEffect(() => {
    if (!inFlight) return;
    const t = setInterval(() => void loadDocs(), 4000);
    return () => clearInterval(t);
  }, [inFlight, loadDocs]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list);
    const tooBig = picked.filter((f) => f.size > MAX_BYTES);
    setFiles((prev) => [...prev, ...picked.filter((f) => f.size <= MAX_BYTES)]);
    setUploadMsg(
      tooBig.length
        ? { kind: "error", text: `Skipped (over 20 MB): ${tooBig.map((f) => f.name).join(", ")}` }
        : null,
    );
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    setUploadMsg(null);
    try {
      let res: Response;
      if (mode === "files") {
        if (!files.length) throw new Error("Choose at least one file.");
        const fd = new FormData();
        files.forEach((f) => fd.append("files", f));
        Object.entries(scopeFields()).forEach(([k, v]) => fd.append(k, v));
        fd.append("kind", kind);
        res = await fetch("/api/knowledge/documents", { method: "POST", body: fd });
      } else {
        if (!noteTitle.trim() || !noteBody.trim()) throw new Error("Title and text are required.");
        res = await fetch("/api/knowledge/documents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: noteTitle.trim(), body: noteBody.trim(), kind, ...scopeFields() }),
        });
      }
      const json = await readJson<{
        documents?: Array<{ id: string; title: string; index_status: string; chunks?: number; error?: string }>;
      }>(res);
      const out = json.documents ?? [];
      const failed = out.filter((d) => d.error || d.index_status === "failed");
      const chunks = out.reduce((n, d) => n + (d.chunks ?? 0), 0);
      setUploadMsg(
        failed.length
          ? { kind: "error", text: failed.map((d) => `${d.title}: ${d.error ?? "failed"}`).join("; ") }
          : { kind: "ok", text: `Added ${out.length} document${out.length === 1 ? "" : "s"} (${chunks} chunks). Graph extraction continues in the background.` },
      );
      setFiles([]);
      setNoteTitle("");
      setNoteBody("");
      if (fileInput.current) fileInput.current.value = "";
      await loadDocs();
    } catch (err) {
      setUploadMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setUploading(false);
    }
  }

  async function reindex(doc: KbDocument) {
    setBusyId(doc.id);
    try {
      await readJson(
        await fetch("/api/knowledge/reindex", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: doc.id }),
        }),
      );
      await loadDocs();
    } catch (err) {
      setListError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(doc: KbDocument) {
    if (!window.confirm(`Delete "${doc.title}" and its chunks and graph entries? This cannot be undone.`)) return;
    setBusyId(doc.id);
    try {
      await readJson(await fetch(`/api/knowledge/documents?id=${encodeURIComponent(doc.id)}`, { method: "DELETE" }));
      await loadDocs();
    } catch (err) {
      setListError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const qs = new URLSearchParams({ q: query.trim() });
      if (scope === "agent" && agentKey) qs.set("agent_key", agentKey);
      if (department) qs.set("department", department);
      const json = await readJson<Partial<SearchResult>>(await fetch(`/api/knowledge/search?${qs}`, { cache: "no-store" }));
      setResult({ chunks: json.chunks ?? [], entities: json.entities ?? [], relations: json.relations ?? [] });
    } catch (err) {
      setResult(null);
      setSearchError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function toggleGraph() {
    const next = !graphOpen;
    setGraphOpen(next);
    if (!next) return;
    setGraphError(null);
    try {
      const json = await readJson<{ entities?: GraphEntity[]; relations?: GraphRelation[] }>(
        await fetch(`/api/knowledge/graph?scope_key=${encodeURIComponent(scopeKey)}`, { cache: "no-store" }),
      );
      setGraph({ entities: json.entities ?? [], relations: json.relations ?? [] });
    } catch (err) {
      setGraphError((err as Error).message);
    }
  }

  const statItems: Array<[string, number | undefined]> = [
    ["Documents", stats?.documents ?? (loaded && !listError ? docs.length : undefined)],
    ["Chunks / vectors", stats?.chunks],
    ["Graph entities", stats?.entities],
    ["Relations", stats?.relations],
  ];

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="size-4 text-primary" aria-hidden />
                {title}
              </CardTitle>
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
            <Badge variant="outline" className="font-mono text-[10px]">
              {scopeKey}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statItems.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 rounded-xl border border-border bg-background/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>

          {/* Upload */}
          <form onSubmit={upload} className="flex flex-col gap-3 text-sm" aria-labelledby={`${idPrefix}-upload`}>
            <div className="flex flex-wrap items-center gap-2">
              <span id={`${idPrefix}-upload`} className="sr-only">
                Add knowledge
              </span>
              <div role="tablist" aria-label="Upload method" className="inline-flex rounded-lg border border-border p-0.5">
                {(
                  [
                    ["files", "Upload files", FileUp],
                    ["text", "Paste text", StickyNote],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={mode === value}
                    onClick={() => setMode(value)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {label}
                  </button>
                ))}
              </div>
              <label htmlFor={`${idPrefix}-kind`} className="ml-auto text-xs text-muted-foreground">
                Kind
              </label>
              <select id={`${idPrefix}-kind`} value={kind} onChange={(e) => setKind(e.target.value)} className={fieldClass}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k === "sop" || k === "faq" ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            {mode === "files" ? (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Drop files here or press Enter to choose files"
                  onClick={() => fileInput.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInput.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    addFiles(e.dataTransfer.files);
                  }}
                  className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center outline-none transition-colors focus-visible:border-primary ${
                    dragging ? "border-primary bg-primary/10" : "border-border bg-background/60 hover:border-primary/40"
                  }`}
                >
                  <FileUp className="size-5 text-primary" aria-hidden />
                  <p className="font-medium">Drop files or click to choose</p>
                  <p className="text-xs text-muted-foreground">PDF, DOCX, HTML, Markdown, TXT, CSV, JSON · up to 20 MB each</p>
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept={ACCEPT}
                  className="sr-only"
                  aria-label="Choose files to upload"
                  onChange={(e) => addFiles(e.target.files)}
                />
                {files.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {files.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-xs">
                        <span className="truncate">{f.name}</span>
                        <span className="flex items-center gap-2 text-muted-foreground">
                          {formatBytes(f.size)}
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Remove ${f.name}`}
                            onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <>
                <input
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Title"
                  aria-label="Note title"
                  className={fieldClass}
                />
                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Paste text, notes or a policy…"
                  aria-label="Note text"
                  className={`${fieldClass} py-2 text-xs`}
                />
              </>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="sm" disabled={uploading}>
                {uploading
                  ? "Uploading & indexing…"
                  : mode === "text"
                    ? "Save note"
                    : files.length
                      ? `Upload ${files.length} file${files.length === 1 ? "" : "s"}`
                      : "Upload files"}
              </Button>
              <p
                aria-live="polite"
                className={`text-xs ${uploadMsg?.kind === "error" ? "text-destructive" : "text-success"}`}
              >
                {uploadMsg?.text}
              </p>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Document list */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Documents ({docs.length})</CardTitle>
          <Button size="xs" variant="outline" onClick={() => void loadDocs()} aria-label="Refresh document list">
            <RefreshCw aria-hidden />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {listError && <p className="text-xs text-destructive" role="alert">{listError}</p>}
          {!loaded ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents in this knowledge base yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Title</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 text-right font-medium">Size</th>
                    <th className="py-2 pr-3 text-right font-medium">Chunks</th>
                    <th className="py-2 pr-3 text-right font-medium">Entities</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Updated</th>
                    <th className="py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id} className="border-b border-border/60 align-top last:border-0">
                      <td className="py-2 pr-3">
                        <div className="font-medium">{d.title}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {d.kind}
                          {d.file_name && d.file_name !== d.title ? ` · ${d.file_name}` : ""}
                        </div>
                        {d.index_status === "failed" && d.index_error && (
                          <div className="mt-1 text-[11px] text-destructive">{d.index_error}</div>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {d.source_type ? (
                          <Badge variant="secondary" className="uppercase text-[10px]">{d.source_type}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-xs whitespace-nowrap">{formatBytes(d.size_bytes)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-xs">{d.chunk_count ?? 0}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-xs">{d.entity_count ?? 0}</td>
                      <td className="py-2 pr-3">
                        <StatusBadge doc={d} />
                      </td>
                      <td className="py-2 pr-3 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(d.updated_at).toLocaleDateString()}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={busyId === d.id}
                          onClick={() => void reindex(d)}
                          aria-label={`Reindex ${d.title}`}
                        >
                          <RefreshCw aria-hidden />
                          Reindex
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={busyId === d.id}
                          onClick={() => void remove(d)}
                          aria-label={`Delete ${d.title}`}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Retrieval test */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="size-4 text-primary" aria-hidden />
              Ask this database
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Runs the same retrieval agents use (vector chunks + graph) so you can check what they would find.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form onSubmit={search} className="flex gap-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. what is our refund policy?"
                aria-label="Question to search this knowledge base"
                className={`${fieldClass} flex-1`}
              />
              <Button type="submit" size="sm" disabled={searching}>
                {searching ? "…" : "Search"}
              </Button>
            </form>
            {searchError && <p className="text-xs text-destructive" role="alert">{searchError}</p>}
            {result && (
              <div className="flex max-h-96 flex-col gap-2 overflow-y-auto" aria-live="polite">
                {result.chunks.length === 0 && (
                  <p className="text-xs text-muted-foreground">No matching chunks. Agents would get no extra context.</p>
                )}
                {result.chunks.map((c, i) => (
                  <div key={c.id ?? i} className="rounded-lg border border-border bg-background/60 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{c.title ?? "Untitled"}</span>
                      <span className="flex items-center gap-1.5">
                        {(c.scope_key ?? c.scope) && (
                          <Badge variant="outline" className="font-mono text-[10px]">{c.scope_key ?? c.scope}</Badge>
                        )}
                        {typeof c.score === "number" && (
                          <Badge variant="secondary" className="tabular-nums text-[10px]">{c.score.toFixed(3)}</Badge>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-3 text-muted-foreground">{c.snippet ?? c.content}</p>
                  </div>
                ))}
                {(result.entities.length > 0 || result.relations.length > 0) && (
                  <div className="rounded-lg border border-border p-2.5 text-xs">
                    <p className="mb-1.5 font-semibold">Matched graph</p>
                    <div className="flex flex-wrap gap-1">
                      {result.entities.map((en) => (
                        <Badge key={en.id ?? en.name} variant="outline" title={en.description}>
                          {en.name}
                          {en.entity_type && <span className="text-muted-foreground"> · {en.entity_type}</span>}
                        </Badge>
                      ))}
                    </div>
                    {result.relations.length > 0 && (
                      <ul className="mt-2 flex flex-col gap-0.5 text-muted-foreground">
                        {result.relations.map((r, i) => (
                          <li key={i}>
                            {relationLabel(r, result.entities)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Graph view */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Network className="size-4 text-primary" aria-hidden />
              Knowledge graph
            </CardTitle>
            <Button size="xs" variant="outline" onClick={() => void toggleGraph()} aria-expanded={graphOpen}>
              {graphOpen ? "Hide" : "Show entities"}
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs">
            {!graphOpen ? (
              <p className="text-muted-foreground">
                Entities and relations extracted from this knowledge base&apos;s documents (graph RAG).
              </p>
            ) : graphError ? (
              <p className="text-destructive" role="alert">{graphError}</p>
            ) : !graph ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : graph.entities.length === 0 ? (
              <p className="text-muted-foreground">No entities extracted yet.</p>
            ) : (
              <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
                {[...graph.entities]
                  .sort((a, b) => (b.mention_count ?? 0) - (a.mention_count ?? 0))
                  .slice(0, 40)
                  .map((en) => {
                    const rels = graph.relations.filter((r) => r.source_entity_id === en.id);
                    return (
                      <li key={en.id} className="rounded-lg border border-border bg-background/60 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{en.name}</span>
                          <span className="flex items-center gap-1.5">
                            {en.entity_type && <Badge variant="secondary" className="text-[10px]">{en.entity_type}</Badge>}
                            {en.mention_count != null && (
                              <span className="tabular-nums text-muted-foreground">×{en.mention_count}</span>
                            )}
                          </span>
                        </div>
                        {en.description && <p className="mt-0.5 line-clamp-2 text-muted-foreground">{en.description}</p>}
                        {rels.length > 0 && (
                          <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground">
                            {rels.slice(0, 6).map((r, i) => (
                              <li key={i}>→ {relationLabel(r, graph.entities)}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function relationLabel(r: GraphRelation, entities: GraphEntity[]) {
  const name = (id?: string, fallback?: string) => entities.find((e) => e.id === id)?.name ?? fallback ?? id ?? "?";
  return `${name(r.source_entity_id, r.source_name ?? r.source)} — ${r.relation} → ${name(r.target_entity_id, r.target_name ?? r.target)}`;
}

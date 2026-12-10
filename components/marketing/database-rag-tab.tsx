"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Database, FileUp, Plug, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { KnowledgeScope } from "@/lib/marketing/rag";

type DocRow = {
  id: string;
  title: string;
  kind: string;
  department: string | null;
  updated_at: string;
};

type SearchHit = {
  id: string;
  title: string;
  kind: string;
  department: string | null;
  content: string;
  score: number;
};

export function DatabaseRagTab({
  knowledgeScope,
  documents,
  mcpServers,
}: {
  knowledgeScope: KnowledgeScope;
  documents: DocRow[];
  mcpServers: Array<{ id: string; name: string; status: string }>;
}) {
  const router = useRouter();
  const [scope, setScope] = useState<KnowledgeScope>(knowledgeScope);
  const [savingScope, setSavingScope] = useState(false);

  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("playbook");
  const [targetDb, setTargetDb] = useState<"department" | "global">("department");
  const [body, setBody] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  async function updateScope(next: KnowledgeScope) {
    setScope(next);
    setSavingScope(true);
    await fetch("/api/marketing/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ knowledge_scope: next }),
    });
    setSavingScope(false);
    router.refresh();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
    const text = await file.text();
    setBody(text.slice(0, 180000));
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setUploading(true);
    setUploadMsg(null);
    const res = await fetch("/api/marketing/database", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), kind, scope: targetDb, body: body.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    setUploading(false);
    if (!res.ok) {
      setUploadMsg(json.error ?? "Upload failed");
      return;
    }
    setUploadMsg(`Indexed "${title.trim()}" into ${json.chunks_indexed ?? 1} RAG chunks.`);
    setTitle("");
    setBody("");
    router.refresh();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/marketing/database?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    router.refresh();
  }

  async function runRagSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    const res = await fetch(`/api/marketing/database?q=${encodeURIComponent(query.trim())}&scope=${scope}`);
    const json = await res.json().catch(() => ({ hits: [] }));
    setSearching(false);
    setHits(json.hits ?? []);
  }

  const visibleDocs = documents.filter((d) => {
    if (scope === "department_only") return d.department === "marketing";
    if (scope === "global_only") return d.department === null;
    return d.department === null || d.department === "marketing";
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Scope Switcher */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="size-4 text-primary" />
                Department Database &amp; RAG Knowledge Scope
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Choose whether Marketing bots read only Marketing&apos;s private database, both Global + Marketing, or Global Company DB only.
              </p>
            </div>
            {savingScope && <Badge variant="outline">Saving...</Badge>}
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            { id: "department_only", label: "Marketing DB Only", desc: "Isolated to documents uploaded for Marketing." },
            { id: "global_and_department", label: "Global + Marketing DB", desc: "Combines company-wide docs with Marketing RAG." },
            { id: "global_only", label: "Global Company DB Only", desc: "Uses only shared company-wide knowledge." },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateScope(opt.id as KnowledgeScope)}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                scope === opt.id ? "border-primary bg-primary/10" : "border-border bg-background/70 hover:border-primary/40"
              }`}
            >
              <p className="text-sm font-semibold">{opt.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{opt.desc}</p>
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Document Upload + RAG Chunker */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileUp className="size-4 text-primary" />
              Upload Document to RAG Pipeline
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpload} className="flex flex-col gap-3 text-sm">
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title"
                  className="sm:col-span-2 rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
                />
                <select
                  value={targetDb}
                  onChange={(e) => setTargetDb(e.target.value as "department" | "global")}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
                >
                  <option value="department">Marketing DB</option>
                  <option value="global">Global DB</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 outline-none focus:border-primary"
                >
                  <option value="playbook">Playbook</option>
                  <option value="messaging">Messaging House</option>
                  <option value="brand">Brand Guide</option>
                  <option value="sop">SOP / Research</option>
                  <option value="faq">FAQ</option>
                  <option value="pricing">Pricing</option>
                </select>
                <input
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleFileSelect}
                  className="text-xs text-muted-foreground file:mr-2 file:rounded-md file:border file:border-border file:bg-card file:px-2.5 file:py-1 file:text-xs"
                />
              </div>

              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Paste or upload document content — automatically split into overlapping RAG chunks..."
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
              />

              <div className="flex items-center justify-between gap-2">
                <Button type="submit" size="sm" disabled={uploading}>
                  {uploading ? "Chunking & Indexing..." : "Upload & Process RAG"}
                </Button>
                {uploadMsg && <span className="text-xs text-success">{uploadMsg}</span>}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* External RAG / MCP + Search Tester */}
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Plug className="size-4 text-primary" />
                External RAG &amp; MCP Tools
              </CardTitle>
              <Link href="/connections" className="text-xs font-medium text-primary hover:underline">
                + Connect External MCP →
              </Link>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {mcpServers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No external RAG or MCP servers attached to Marketing yet. Connect Pinecone, Qdrant, Supabase, or custom MCP tools on the Connections page.
                </p>
              ) : (
                mcpServers.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <span className="font-medium">{m.name}</span>
                    <Badge variant={m.status === "ok" ? "outline" : "secondary"}>{m.status}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Search className="size-4 text-primary" />
                Test RAG Retrieval ({scope.replace(/_/g, " ")})
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <form onSubmit={runRagSearch} className="flex gap-2">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Query Marketing RAG chunks..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
                />
                <Button type="submit" size="sm" disabled={searching}>
                  {searching ? "..." : "Search"}
                </Button>
              </form>
              {hits.length > 0 && (
                <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                  {hits.map((h) => (
                    <div key={h.id} className="rounded-lg border border-border bg-background/60 p-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{h.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {h.department ? "Marketing DB" : "Global DB"}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">{h.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Indexed Documents List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Active Documents ({visibleDocs.length})</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {visibleDocs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents in the selected scope yet.</p>
          ) : (
            visibleDocs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[11px]">{d.kind}</Badge>
                  <span className="font-medium">{d.title}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {d.department ? "Marketing DB" : "Global DB"}
                  </Badge>
                </div>
                <Button size="icon-xs" variant="ghost" onClick={() => handleDelete(d.id)} aria-label="Delete document">
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

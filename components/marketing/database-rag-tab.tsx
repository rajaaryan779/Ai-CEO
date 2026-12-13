"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Database, Plug } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KnowledgeBase } from "@/components/knowledge/knowledge-base";
import type { KnowledgeScope } from "@/lib/marketing/rag";

export function DatabaseRagTab({
  knowledgeScope,
  mcpServers,
}: {
  knowledgeScope: KnowledgeScope;
  mcpServers: Array<{ id: string; name: string; status: string }>;
}) {
  const router = useRouter();
  const [scope, setScope] = useState<KnowledgeScope>(knowledgeScope);
  const [savingScope, setSavingScope] = useState(false);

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

      <KnowledgeBase
        scope="department"
        department="marketing"
        title="Marketing database"
        description="Shared by every Marketing agent. Which databases they read is set by the scope switch above."
      />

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
    </div>
  );
}

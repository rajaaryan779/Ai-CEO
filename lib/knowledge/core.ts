// Pure helpers for the knowledge backend (no IO), tested by knowledge.check.mjs.

export type KnowledgeScopeSetting = "department_only" | "global_and_department" | "global_only";

export type ScopeInput = { department?: string | null; agentKey?: string | null };

// Mirrors the generated scope_key column (supabase/migrations/20261214000000_knowledge_graph_rag.sql).
export function scopeKeyOf({ department, agentKey }: ScopeInput): string {
  if (agentKey) return `agent:${agentKey}`;
  if (department) return `dept:${department}`;
  return "company";
}

// "marketing:seo" -> "marketing"; "marketing" -> "marketing"; "ceo" -> null.
export function departmentOfAgent(agentKey?: string | null): string | null {
  if (!agentKey || agentKey === "ceo") return null;
  return agentKey.split(":")[0] || null;
}

// Which scope keys an agent may read. The CEO reads company + every department;
// everyone else reads company and/or their department per the department's
// knowledge_scope setting, plus their own agent scope.
export function resolveScopeKeys(input: {
  agentKey?: string | null;
  department?: string | null;
  setting?: KnowledgeScopeSetting | null;
  allDepartments?: string[];
}): string[] {
  const { agentKey, setting } = input;
  if (agentKey === "ceo") {
    return ["company", ...[...new Set(input.allDepartments ?? [])].sort().map((d) => `dept:${d}`), "agent:ceo"];
  }
  const dept = input.department ?? departmentOfAgent(agentKey);
  const keys: string[] = [];
  if (!dept || setting !== "department_only") keys.push("company");
  if (dept && setting !== "global_only") keys.push(`dept:${dept}`);
  if (agentKey) keys.push(`agent:${agentKey}`);
  return keys;
}

// Entity name normalization for kg_entities.name_norm.
export function normalizeName(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^[\s"'`“”‘’()[\]]+|[\s"'`“”‘’()[\].,;:!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Candidate entity names in a query: all 1-3 word n-grams, normalized.
export function queryNgrams(query: string, maxN = 3, cap = 60): string[] {
  const words = normalizeName(query).split(/[^\p{L}\p{N}&+.-]+/u).filter((w) => w.length > 1);
  const out = new Set<string>();
  for (let n = maxN; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) out.add(words.slice(i, i + n).join(" "));
  }
  return [...out].slice(0, cap);
}

// Reciprocal Rank Fusion over ranked lists of items with an id (k = 60).
export function rrfFuse<T extends { id: string }>(lists: T[][], k = 60): Array<T & { rrf: number }> {
  const scores = new Map<string, { item: T; rrf: number }>();
  for (const list of lists) {
    list.forEach((item, rank) => {
      const prev = scores.get(item.id);
      const add = 1 / (k + rank + 1);
      if (prev) prev.rrf += add;
      else scores.set(item.id, { item, rrf: add });
    });
  }
  return [...scores.values()].sort((a, b) => b.rrf - a.rrf).map(({ item, rrf }) => ({ ...item, rrf }));
}

// Groups chunks into ~maxChars batches for graph extraction.
export function groupChunks<T extends { content: string }>(chunks: T[], maxChars = 6000): T[][] {
  const groups: T[][] = [];
  let cur: T[] = [];
  let len = 0;
  for (const c of chunks) {
    if (cur.length && len + c.content.length > maxChars) {
      groups.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(c);
    len += c.content.length;
  }
  if (cur.length) groups.push(cur);
  return groups;
}

// Merge a new description into an existing one without repeating it.
export function mergeDescription(existing: string, incoming: string, max = 1000): string {
  const a = existing.trim();
  const b = incoming.trim();
  if (!b || a.toLowerCase().includes(b.toLowerCase())) return a.slice(0, max);
  if (!a) return b.slice(0, max);
  return `${a} ${b}`.slice(0, max);
}

export type ContextChunk = { title: string; scope_key: string; content: string };
export type ContextRelation = { source: string; target: string; relation: string; description?: string };

// The retrieval block for prompts: chunks tagged [n] Title (scope), then graph
// facts if room remains. Never longer than maxChars.
export function buildContext(chunks: ContextChunk[], relations: ContextRelation[] = [], maxChars = 7000): string {
  const parts: string[] = [];
  let used = 0;
  chunks.forEach((c, i) => {
    const head = `[${i + 1}] ${c.title} (${c.scope_key})\n`;
    const room = maxChars - used - head.length - 2;
    if (room < 120) return;
    const body = c.content.length > room ? `${c.content.slice(0, room - 1)}…` : c.content;
    parts.push(head + body);
    used += head.length + body.length + 2;
  });
  const facts: string[] = [];
  for (const r of relations) {
    const line = `- ${r.source} —${r.relation}→ ${r.target}${r.description ? `: ${r.description}` : ""}`.slice(0, 240);
    const header = facts.length ? 0 : "Knowledge graph facts:\n".length;
    if (used + header + line.length + 3 > maxChars) break;
    facts.push(line);
    used += header + line.length + 1;
  }
  if (facts.length) parts.push(`Knowledge graph facts:\n${facts.join("\n")}`);
  return parts.join("\n\n");
}

// Small LRU with a TTL for retrieval / pack caches.
export class Lru<V> {
  private map = new Map<string, { v: V; at: number }>();
  private max: number;
  private ttlMs: number;
  constructor(max = 200, ttlMs = 10 * 60_000) {
    this.max = max;
    this.ttlMs = ttlMs;
  }
  get(key: string, now = Date.now()): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    this.map.delete(key);
    if (now - hit.at > this.ttlMs) return undefined;
    this.map.set(key, hit);
    return hit.v;
  }
  set(key: string, v: V, now = Date.now()): void {
    this.map.delete(key);
    this.map.set(key, { v, at: now });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
  get size() {
    return this.map.size;
  }
}

// Turns the API's scope params into a document scope. Returns an error string
// when a required companion field is missing.
export function scopeFromParams(
  scope: string | null | undefined,
  department?: string | null,
  agentKey?: string | null,
): { department: string | null; agentKey: string | null; scopeKey: string } | { error: string } {
  const s = scope || "company";
  if (s === "company") return { department: null, agentKey: null, scopeKey: "company" };
  if (s === "department") {
    if (!department) return { error: "department is required for scope=department" };
    return { department, agentKey: null, scopeKey: `dept:${department}` };
  }
  if (s === "agent") {
    if (!agentKey) return { error: "agent_key is required for scope=agent" };
    const dept = departmentOfAgent(agentKey);
    return { department: dept, agentKey, scopeKey: `agent:${agentKey}` };
  }
  return { error: "scope must be company, department or agent" };
}

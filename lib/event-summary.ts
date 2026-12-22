// One readable line for an event payload, so feeds don't show raw JSON.
// Pure (no imports) so it can be checked with Node type stripping.

const TEXT_KEYS = ["summary", "reason", "headline", "title", "message", "detail", "error", "description"] as const;

export function eventSummary(payload: unknown, max = 160): string {
  if (payload == null) return "";
  if (typeof payload !== "object") return clip(String(payload), max);
  const p = payload as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  const text = TEXT_KEYS.map((k) => str(p[k])).find(Boolean) ?? null;
  const parts = [str(p.decision), str(p.tool), text].filter(Boolean) as string[];
  if (!parts.length && typeof p.cost_usd === "number") {
    parts.push(`$${p.cost_usd.toFixed(4)}`, ...(str(p.purpose) ? [str(p.purpose) as string] : []));
  }
  if (!parts.length) {
    // Fall back to the first few scalar fields.
    for (const [k, v] of Object.entries(p)) {
      if (["string", "number", "boolean"].includes(typeof v)) parts.push(`${k}: ${v}`);
      else if (Array.isArray(v) && v.length && v.every((x) => typeof x === "string")) parts.push(`${k}: ${v.join(", ")}`);
      if (parts.length === 3) break;
    }
  }
  return clip(parts.join(" · "), max);
}

function clip(s: string, max: number) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

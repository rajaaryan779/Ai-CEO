// Human-readable message from an LLM provider's error body. Providers disagree on the
// shape: OpenAI/Anthropic {error:{message}}, NVIDIA/FastAPI {detail} or {title, detail},
// some proxies {message} or {error:"..."}. Falls back to "<label> HTTP <status>".
export function providerErrorMessage(body: unknown, label: string, status: number): string {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const err = b.error;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const detail = Array.isArray(b.detail)
    ? b.detail.map((d) => str((d as { msg?: unknown })?.msg) ?? JSON.stringify(d)).join("; ")
    : str(b.detail);
  const parts = [
    str((err as { message?: unknown } | undefined)?.message) ?? str(err),
    str(b.message),
    str(b.title),
    detail,
  ].filter((p, i, all): p is string => !!p && all.indexOf(p) === i);
  const text = parts.join(" — ");
  const prefix = `${label} HTTP ${status}`;
  return text ? `${prefix}: ${text.length > 400 ? `${text.slice(0, 400)}…` : text}` : prefix;
}

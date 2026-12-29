// A saved password or key may only go to the address it was saved with.
const ADDRESS_KEYS = ["site_url", "endpoint_url"];
const norm = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\/+$/, "") : "");

export function movesSavedSecret(saved: Record<string, unknown>, incoming: Record<string, unknown>): boolean {
  return ADDRESS_KEYS.some((k) => k in incoming && norm(incoming[k]) !== norm(saved[k]));
}

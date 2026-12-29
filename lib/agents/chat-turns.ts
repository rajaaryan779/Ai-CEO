// A founder message whose reply failed is stored with no assistant turn after it.
// Drop such orphans so the model never gets two founder turns in a row.
// Pure (no `@/` imports) so chat-turns.check.mjs can load it.
export function withoutOrphanUserTurns<T extends { role: string }>(turns: T[]): T[] {
  return turns.filter((t, i) => !(t.role === "user" && turns[i + 1]?.role === "user"));
}

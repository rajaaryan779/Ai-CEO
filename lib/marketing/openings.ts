// Pure rules for a draft's opening lines and for what the writer learns from the
// founder's edits (no network, no database), checked by openings.check.mjs.

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

// The model returns openings and the rest of the post apart. If it repeated an
// opening at the top of the rest anyway, the copy is dropped.
export function cleanOpenings(openings: string[], rest: string) {
  const unique = [...new Set(openings.map(tidy).filter((o) => o && o.length <= 200))].slice(0, 3);
  let body = rest.trim();
  for (const o of unique) if (body.startsWith(o)) body = body.slice(o.length).trim();
  return { openings: unique, rest: body };
}

export const joinOpening = (opening: string | undefined, rest: string) => [opening, rest].filter(Boolean).join("\n\n");

// Puts another opening at the top. The old one is whichever saved opening the
// post starts with, else its first paragraph.
export function swapOpening(body: string, openings: string[], next: string) {
  const current = openings.find((o) => body.startsWith(o));
  const rest = current ? body.slice(current.length) : body.slice(body.indexOf("\n\n") >= 0 ? body.indexOf("\n\n") : body.length);
  return joinOpening(next, rest.trim());
}

export type Edit = { content_id: string; channel?: string | null; before: string; after: string };

// The latest few drafts the founder changed, as first written and as left.
// `edits` is oldest first; several saves to one draft count as one change.
export function editExamples(edits: Edit[], max = 4) {
  const byDraft = new Map<string, Edit>();
  for (const e of edits) {
    const seen = byDraft.get(e.content_id);
    byDraft.delete(e.content_id);
    byDraft.set(e.content_id, seen ? { ...e, before: seen.before } : e);
  }
  return [...byDraft.values()].filter((e) => tidy(e.before) !== tidy(e.after)).slice(-max);
}

const short = (s: string) => (s.length > 700 ? `${s.slice(0, 700)}…` : s).replace(/<\/?(edit|founder_edits|was|now)\b[^>]*>/gi, "");

export function editsBlock(edits: Edit[]) {
  const examples = editExamples(edits);
  if (!examples.length) return "";
  return (
    `\n\n<founder_edits>\nHow the founder changed earlier drafts. Copy their habits (length, tone, how they open, what they cut). ` +
    `Never take a fact or a number from these.\n` +
    examples.map((e) => `<edit channel="${(e.channel ?? "").replace(/[^a-z]/gi, "")}">\n<was>\n${short(e.before)}\n</was>\n<now>\n${short(e.after)}\n</now>\n</edit>`).join("\n") +
    `\n</founder_edits>`
  );
}

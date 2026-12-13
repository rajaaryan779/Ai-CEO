// The one chunker for every knowledge writer: paragraph- and heading-aware,
// ~1000 chars with ~150 chars of overlap. Every chunk is at most maxChars long.
// A markdown heading starts a new chunk (without overlap) once the current one
// is reasonably full, so sections stay together.

const HEADING = /^#{1,6}\s/;

function hardSplit(text: string, limit: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf(" ", limit);
    if (cut < limit * 0.5) cut = limit;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// Paragraphs, with heading lines as their own blocks; anything longer than
// `limit` is split at sentence ends, then at spaces.
function blocksOf(text: string, limit: number): string[] {
  const blocks: string[] = [];
  for (const para of text.split(/\n{2,}/)) {
    let buf: string[] = [];
    const flush = () => {
      const b = buf.join("\n").trim();
      if (b) blocks.push(b);
      buf = [];
    };
    for (const line of para.split("\n")) {
      if (HEADING.test(line)) {
        flush();
        blocks.push(line.trim());
      } else buf.push(line);
    }
    flush();
  }
  return blocks.flatMap((b) => {
    if (b.length <= limit) return [b];
    const pieces: string[] = [];
    let cur = "";
    for (const s of b.split(/(?<=[.!?])\s+/)) {
      for (const part of s.length > limit ? hardSplit(s, limit) : [s]) {
        if (cur && cur.length + 1 + part.length > limit) {
          pieces.push(cur);
          cur = part;
        } else cur = cur ? `${cur} ${part}` : part;
      }
    }
    if (cur) pieces.push(cur);
    return pieces;
  });
}

function tailOf(text: string, overlap: number): string {
  if (overlap <= 0 || text.length <= overlap) return "";
  const raw = text.slice(-overlap);
  const space = raw.search(/\s/);
  return (space >= 0 ? raw.slice(space) : raw).trim();
}

export function chunkText(raw: string, maxChars = 1000, overlap = 150): string[] {
  const clean = raw.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];
  const ov = Math.max(0, Math.min(overlap, Math.floor(maxChars / 3)));

  const chunks: string[] = [];
  let cur = "";
  for (const block of blocksOf(clean, maxChars - ov - 2)) {
    const isHeading = HEADING.test(block);
    const joined = cur ? `${cur}\n\n${block}` : block;
    if (cur && (joined.length > maxChars || (isHeading && cur.length >= maxChars * 0.4))) {
      chunks.push(cur);
      const tail = isHeading ? "" : tailOf(cur, ov);
      cur = tail ? `${tail}\n\n${block}` : block;
    } else {
      cur = joined;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

// Kept for older callers (lib/marketing/rag.ts).
export const chunkDocument = chunkText;

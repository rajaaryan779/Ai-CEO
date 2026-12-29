// Pure rules for the Content & Creative Bot (no network, no database), checked
// by creative.check.mjs. The model writes; these decide if a draft is usable.
import { validateClaims, type ClaimRecord } from "./claims.ts";

type PlatformRule = { max: number; guide: string };

export const PLATFORMS: Record<string, PlatformRule> = {
  linkedin: {
    max: 3000,
    guide: "80 to 220 words; a first line that states one concrete point in under 140 characters; short paragraphs with a blank line between them; end with one real question or one next step; 0 to 3 hashtags",
  },
  x: { max: 280, guide: "one idea, at most 250 characters including any link; 0 or 1 hashtag" },
  instagram: { max: 2200, guide: "a caption of 40 to 120 words that works under an image; the point is in the first line; 3 to 5 specific hashtags" },
  facebook: { max: 5000, guide: "40 to 120 words, conversational, one next step; 0 to 2 hashtags" },
};

// "Twitter", "LinkedIn post" and "ig" all mean a channel we know.
export function platformFor(raw: unknown): string {
  const p = String(raw ?? "linkedin").toLowerCase();
  if (/linked/.test(p)) return "linkedin";
  if (/insta|^ig\b/.test(p)) return "instagram";
  if (/facebook|^fb\b/.test(p)) return "facebook";
  if (/twitter|^x\b/.test(p)) return "x";
  throw new Error(`no writing rules for "${p}"; use linkedin, x, instagram or facebook`);
}

export type Slide = { heading: string; text: string };

// A carousel is saved as readable text: the caption, then "[Slide 1] Heading"
// blocks. The publish gate reads all of it, and the slide images render from it.
export function joinSlides(caption: string, slides: Slide[]) {
  const line = (s: string) => s.replace(/\s+/g, " ").trim();
  return [caption.trim(), ...slides.map((s, i) => `[Slide ${i + 1}] ${line(s.heading)}\n${line(s.text)}`)].join("\n\n");
}

export function splitSlides(body: string): { caption: string; slides: Slide[] } {
  const [caption, ...rest] = body.split(/\n\n(?=\[Slide \d+\] )/);
  return {
    caption: caption.trim(),
    slides: rest.map((block) => {
      const [first, ...text] = block.split("\n");
      return { heading: first.replace(/^\[Slide \d+\] /, "").trim(), text: text.join(" ").trim() };
    }),
  };
}

const tidyTag = (t: string) => `#${t.replace(/[^\p{L}\p{N}_]/gu, "")}`;

export function withHashtags(body: string, tags: string[]) {
  const clean = [...new Set(tags.map(tidyTag))].filter((t) => t.length > 1 && !body.includes(t));
  return clean.length ? `${body.trim()}\n\n${clean.join(" ")}` : body.trim();
}

// Why a draft isn't ready, in words the writer (and the founder) can act on.
// `facts` is everything the company has actually stated: a number found there or
// in the Claims Library is grounded, any other number was made up.
export function draftProblems(text: string, opts: { facts: string; claims?: ClaimRecord[]; platform?: string; now?: Date }): string[] {
  const { ungrounded, expired } = validateClaims(text, [...(opts.claims ?? []), { claim_text: opts.facts }], opts.now);
  const problems: string[] = [];
  if (ungrounded.length) problems.push(`numbers not found in the company's facts: ${ungrounded.join(", ")}`);
  if (expired.length) problems.push(`claims that have expired: ${expired.join(", ")}`);
  if (/\[(?:insert|your|company|name|link|x+)\b[^\]]*\]|lorem ipsum/i.test(text)) problems.push("contains placeholder text");
  const max = opts.platform ? PLATFORMS[opts.platform]?.max : undefined;
  if (max && text.length > max) problems.push(`${text.length} characters, over the ${max} limit for ${opts.platform}`);
  return problems;
}

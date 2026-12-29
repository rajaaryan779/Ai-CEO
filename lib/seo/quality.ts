// Wording problems that make a page read like filler: stock phrases, claims without a
// source, long sentences, repeated paragraphs. Phrase and claim rules adapted from
// AgriciDaniel/claude-seo (MIT), content_quality.py, content_humanize.py and content_verify.py.
import { words, type PageFacts } from "./page.ts";

// [stock phrase, what to do instead]. English only.
const STOCK: Array<[RegExp, string]> = [
  [/\bdelv(?:e|ing) (?:deeper )?into\b/gi, "explore"],
  [/\b(?:ever-evolving|ever-changing)\b/gi, "changing"],
  [/\bin today'?s (?:fast-paced|digital|competitive|modern)[\w-]* (?:world|age|landscape|era)\b/gi, "today"],
  [/\bnavigat(?:e|ing) the (?:complexities|landscape)\b/gi, "handle"],
  [/\b(?:rich|intricate|complex) tapestry\b|\btapestry of\b/gi, "range of"],
  [/\bembark(?:ing)? on (?:a|this|your) journey\b/gi, "start"],
  [/\ba (?:testament to|beacon of)\b/gi, "say what it proves"],
  [/\b(?:leverag(?:e|ing)|harness(?:ing)?) the power of\b/gi, "use"],
  [/\bby leveraging\b/gi, "by using"],
  [/\bunlock(?:ing)? (?:the )?(?:full |true )?potential\b/gi, "say the actual gain"],
  [/\b(?:elevate|transform|supercharge) your\b/gi, "improve your"],
  [/\brevolutioni[sz](?:e|ing) the way\b/gi, "change how"],
  [/\bgame[-\s]?chang(?:ers?|ing)\b/gi, "say what changes"],
  [/\b(?:cutting-edge|state-of-the-art)\b/gi, "modern"],
  [/\bseamless(?:ly)? integrat(?:e|es|ion|ing)\b/gi, "say what it connects to"],
  [/\bit'?s (?:important to note|worth noting) that\b/gi, "delete it"],
  [/\b(?:needless to say|it goes without saying|as we all know|without further ado)\b/gi, "delete it"],
  [/\b(?:in conclusion|in summary|in essence|to summarize|in a nutshell),/gi, "delete it"],
  [/(?:^|[.!?]\s+)(?:moreover|furthermore),/gi, "delete it"],
  [/\bat the end of the day\b/gi, "delete it"],
  [/\bwhen it comes to\b/gi, "for"],
  [/\b(?:first and foremost|last but not least)\b/gi, "first / finally"],
  [/\blet'?s (?:dive in(?:to)?|take a (?:closer|deeper) look)\b/gi, "start with the point"],
  [/\bin the (?:realm|world) of\b/gi, "in"],
];

// Statements a reader would want a source for. Our own prices and timelines are not among them.
const CLAIMS: RegExp[] = [
  // "100% ownership" is an offer, not a statistic.
  /\b(?!100\s*(?:%|percent))\d+(?:\.\d+)?\s*(?:%|percent)(?:\s+of\s+[a-z]+(?:\s+[a-z]+){0,3})?/gi,
  /[$€£₹]\s?\d+(?:\.\d+)?\s*(?:million|billion|trillion)\b/gi,
  /\b\d+(?:\.\d+)?\s*(?:million|billion|trillion)\b/gi,
  /\b(?:studies|research|surveys|experts|data) (?:shows?|says?|suggests?|founds?|indicates?|agree)\b/gi,
  /\b(?:Forrester|Gartner|McKinsey|Nielsen|Statista|Deloitte|PwC) (?:said|says|reports?|found|notes?|estimates?)\b/gi,
  /\b\d+(?:\.\d+)?\s*(?:x|times) (?:more|less|faster|slower|higher|lower|better)\b/gi,
];
const NAMED_SOURCE = /\b(?:source\s*:|according to (?:the |a )?[A-Z])/;

export type Quality = {
  words: number;
  stock_phrases: Array<{ found: string; instead: string; times: number }>;
  unsourced_claims: Array<{ claim: string; where: string }>;
  long_sentences: string[];
  repeated: string[];
  facts_per_100_words: number;
  hidden_characters: number;
};

export function checkQuality(p: Pick<PageFacts, "text" | "blocks">): Quality {
  const text = p.text.replace(/[’‘]/g, "'");
  const stock_phrases = STOCK.flatMap(([re, instead]) => {
    const hits = text.match(re);
    return hits ? [{ found: hits[0].replace(/^[.!?]\s+/, ""), instead, times: hits.length }] : [];
  }).sort((a, b) => b.times - a.times);

  const unsourced_claims = new Map<string, { claim: string; where: string }>();
  const long_sentences: string[] = [];
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const b of p.blocks) {
    const key = b.text.toLowerCase();
    if (words(b.text).length >= 12) (seen.has(key) ? repeated : seen).add(seen.has(key) ? b.text : key);
    for (const s of b.text.split(/(?<=[.!?])\s+/)) if (words(s).length > 32) long_sentences.push(s);
    if (b.sourced || NAMED_SOURCE.test(b.text)) continue;
    // One entry per sentence: "40% of 2 million users" is one claim.
    for (const s of b.text.split(/(?<=[.!?])\s+/)) if (CLAIMS.some((re) => { re.lastIndex = 0; return re.test(s); })) unsourced_claims.set(s, { claim: s, where: b.heading });
  }
  const n = words(p.text).length;
  const facts = (text.match(/\b\d[\d,.]*\b/g) ?? []).length + (text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g) ?? []).length;
  return {
    words: n,
    stock_phrases,
    unsourced_claims: [...unsourced_claims.values()],
    long_sentences,
    repeated: [...repeated],
    facts_per_100_words: n ? Math.round((facts / n) * 1000) / 10 : 0,
    hidden_characters: (p.text.match(/[\u00ad\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\ufeff]/g) ?? []).length,
  };
}

// Pure helpers for the chat research step (lib/intelligence/chat-research.ts).
// No IO, so lib/intelligence/research-text.check.mjs can test them with plain node.

/** Questions about something current: these also get a dated news search. */
export function wantsRecency(text: string): boolean {
  return /\b(latest|newest|recent|recently|today|tonight|yesterday|this (week|month|year)|right now|now|current(ly)?|news|update[sd]?|announce[sd]?|announcement|launch(ed|es)?|release[sd]?|tweet(s|ed)?|post(s|ed)?|price|pricing|cost|stock|trending|breaking)\b/i.test(
    text,
  );
}

const LOGIN_WALLED = /(^|\.)(x\.com|twitter\.com|facebook\.com|instagram\.com|linkedin\.com|tiktok\.com|threads\.net)$/i;

/** Sites that show logged-out visitors (and our crawler) a login wall instead of the posts. */
export function isLoginWalled(url: string): boolean {
  try {
    return LOGIN_WALLED.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Keep the start and end of a long text, cut on word boundaries, with a marker in the middle.
 * Pages put the key facts early (title, lead, prices) and dates or conclusions late, so a
 * 75/25 head/tail split keeps more of what matters than a plain head cut. (Same idea as
 * Hermes' web_tools_truncate.)
 */
export function truncateHeadTail(text: string, maxChars: number): { text: string; truncated: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return { text: clean, truncated: false };
  const marker = " […middle of page omitted…] ";
  const budget = Math.max(0, maxChars - marker.length);
  const headLen = Math.floor(budget * 0.75);
  const tailLen = budget - headLen;
  let head = clean.slice(0, headLen);
  const lastSpace = head.lastIndexOf(" ");
  if (lastSpace > headLen * 0.8) head = head.slice(0, lastSpace);
  let tail = clean.slice(clean.length - tailLen);
  const firstSpace = tail.indexOf(" ");
  if (firstSpace >= 0 && firstSpace < tailLen * 0.2) tail = tail.slice(firstSpace + 1);
  return { text: `${head}${marker}${tail}`, truncated: true };
}

/** Interstitials that arrive as HTTP 200 (Hermes recover_page: "fake success"). */
export function looksLikeBlockPage(title: string, text: string): boolean {
  const t = `${title} ${text.slice(0, 600)}`.toLowerCase();
  return /just a moment|attention required|are you a robot|verify you are human|access denied|one more step|enable javascript|checking your browser|sign in to (continue|view)|log in to (continue|see)|something went wrong\. try reloading/.test(
    t,
  );
}

/** "2026-12-16" style short date, or "" when the input is not a date. */
export function shortDate(raw: string | undefined | null): string {
  if (!raw) return "";
  const t = Date.parse(raw);
  return Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10);
}

/** Normalise a query for caching: case and whitespace do not matter. */
export function cacheKeyFor(query: string, limit: number): string {
  const bucket = limit <= 5 ? 5 : limit <= 10 ? 10 : 20;
  return `${bucket}|${query.toLowerCase().replace(/\s+/g, " ").trim()}`;
}

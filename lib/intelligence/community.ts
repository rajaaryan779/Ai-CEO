// Community listening parsers for listen_community: Hacker News (Algolia API)
// and Reddit (official OAuth API only). Pure functions, no IO.

export type CommunityPost = {
  id: string;
  platform: "hackernews" | "reddit";
  type: "story" | "comment" | "post";
  title: string;
  text: string;
  url: string;
  thread_url: string;
  community: string;
  points: number;
  comments: number;
  created_at: string;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#x27": "'", "#39": "'", "#x2F": "/", "#47": "/" };

export function stripHtml(html: string): string {
  return String(html ?? "")
    .replace(/<p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (ENTITIES[e]) return ENTITIES[e];
      if (/^#x/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
      if (/^#\d/.test(e)) return String.fromCodePoint(Number(e.slice(1)));
      return m;
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

type HnHit = {
  objectID?: string;
  title?: string | null;
  url?: string | null;
  points?: number | null;
  num_comments?: number | null;
  story_title?: string | null;
  story_id?: number | null;
  comment_text?: string | null;
  story_text?: string | null;
  created_at_i?: number;
  _tags?: string[];
};

export function parseHnHits(body: unknown): CommunityPost[] {
  const hits = (body as { hits?: HnHit[] })?.hits;
  if (!Array.isArray(hits)) return [];
  return hits
    .filter((h) => h.objectID && typeof h.created_at_i === "number")
    .map((h) => {
      const isComment = Boolean(h.comment_text) || (h._tags ?? []).includes("comment");
      const threadId = isComment && h.story_id ? String(h.story_id) : String(h.objectID);
      const hnUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
      return {
        id: `hn:${h.objectID}`,
        platform: "hackernews" as const,
        type: isComment ? ("comment" as const) : ("story" as const),
        title: String(h.title || h.story_title || "").trim(),
        text: stripHtml(h.comment_text ?? h.story_text ?? "").slice(0, 500),
        url: h.url || hnUrl,
        thread_url: `https://news.ycombinator.com/item?id=${threadId}`,
        community: "Hacker News",
        points: Number(h.points ?? 0) || 0,
        comments: Number(h.num_comments ?? 0) || 0,
        created_at: new Date(h.created_at_i! * 1000).toISOString(),
      };
    });
}

type RedditChild = {
  data?: {
    id?: string;
    title?: string;
    selftext?: string;
    url?: string;
    permalink?: string;
    subreddit_name_prefixed?: string;
    subreddit?: string;
    score?: number;
    num_comments?: number;
    created_utc?: number;
  };
};

export function parseRedditListing(body: unknown): CommunityPost[] {
  const children = (body as { data?: { children?: RedditChild[] } })?.data?.children;
  if (!Array.isArray(children)) return [];
  return children
    .map((c) => c.data)
    .filter((d): d is NonNullable<RedditChild["data"]> => Boolean(d?.id && typeof d.created_utc === "number"))
    .map((d) => {
      const thread = d.permalink ? `https://www.reddit.com${d.permalink}` : `https://www.reddit.com/comments/${d.id}`;
      return {
        id: `reddit:${d.id}`,
        platform: "reddit" as const,
        type: "post" as const,
        title: String(d.title ?? "").trim(),
        text: stripHtml(d.selftext ?? "").slice(0, 500),
        url: d.url || thread,
        thread_url: thread,
        community: d.subreddit_name_prefixed ?? (d.subreddit ? `r/${d.subreddit}` : "reddit"),
        points: Number(d.score ?? 0) || 0,
        comments: Number(d.num_comments ?? 0) || 0,
        created_at: new Date(d.created_utc! * 1000).toISOString(),
      };
    });
}

// Engagement = points/score + comment count (both are public counters).
export const engagement = (p: CommunityPost) => p.points + p.comments;

export function topByEngagement(posts: CommunityPost[], n = 10): CommunityPost[] {
  return [...posts].sort((a, b) => engagement(b) - engagement(a) || b.created_at.localeCompare(a.created_at)).slice(0, n);
}

// Reddit's `t` window that covers the last `days` days.
export function redditTimeWindow(days: number): "day" | "week" | "month" | "year" | "all" {
  if (days <= 1) return "day";
  if (days <= 7) return "week";
  if (days <= 31) return "month";
  if (days <= 365) return "year";
  return "all";
}

export function communityByPlatform(posts: CommunityPost[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const p of posts) m[`${p.platform}:${p.type}`] = (m[`${p.platform}:${p.type}`] ?? 0) + 1;
  return m;
}

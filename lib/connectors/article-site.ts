// The one website articles are published on: WordPress, or a custom site. Everything else in the app uses
// this file and doesn't need to know which. Relative imports only, so article-site.check.mjs can run it.
import { SITE_NAME, type Article, type PostState, type SendResult, type SentPost, type SiteKind } from "./article-types.ts";
import { checkOnCustomSite, resolveCustomSite, sendToCustomSite } from "./custom-site.ts";
import { checkEditor, checkSentPost, resolveWordPress, sendArticle } from "./wordpress.ts";

export type ArticleSite = {
  kind: SiteKind;
  name: string;
  site: string;
  publish: boolean;
  send(contentId: string, article: Article, previous: SentPost | null, beforeCreate: () => Promise<void>): Promise<SendResult>;
  // Call once before check(), so a wrong login isn't mistaken for deleted articles.
  prepareCheck(): Promise<void>;
  check(sent: SentPost): Promise<PostState>;
};

// null: no website is connected, so publishing is a practice run.
export function resolveSite(env: Record<string, string | undefined>): ArticleSite | null {
  const wordpress = resolveWordPress(env);
  const custom = resolveCustomSite(env);
  if (wordpress.mode === "live" && custom) {
    throw new Error("Two websites are set up. An article has one main website, so remove either the WORDPRESS_ or the BLOG_SITE_ server settings.");
  }
  if (custom) {
    return {
      kind: "custom",
      name: SITE_NAME.custom,
      site: custom.site,
      publish: custom.publish,
      send: (id, article, previous, beforeCreate) => sendToCustomSite(custom, id, article, previous, fetch, beforeCreate),
      prepareCheck: async () => {},
      check: (sent) => checkOnCustomSite(custom, sent),
    };
  }
  if (wordpress.mode === "practice") return null;
  const { config } = wordpress;
  return {
    kind: "wordpress",
    name: SITE_NAME.wordpress,
    site: config.site,
    publish: config.publish,
    send: (id, article, previous, beforeCreate) => sendArticle(config, id, article, previous, fetch, beforeCreate),
    prepareCheck: () => checkEditor(config),
    check: (sent) => checkSentPost(config, sent),
  };
}

// A business can move from WordPress to a custom site at the same address, so the kind counts too.
export type SitePlace = { kind: string; site: string };
export const samePlace = (a: SitePlace, b: SitePlace) => a.kind === b.kind && a.site === b.site;

// The connected website; null when there is none or its settings are wrong.
export function connectedSite(env: Record<string, string | undefined>): SitePlace | null {
  try {
    const site = resolveSite(env);
    return site && { kind: site.kind, site: site.site };
  } catch {
    return null;
  }
}

const host = (site: string) => site.replace(/^https?:\/\//, "");

// Shown on the approval card, so a half-finished setup is a message, not a crash.
export function destinationLine(env: Record<string, string | undefined>, seo?: unknown): string {
  try {
    const site = resolveSite(env);
    if (!site) return "Practice run: no website connected";
    const sent = sentPostFrom(seo);
    const known = sent && sent.status !== "deleted" ? sent : null;
    if (known && samePlace(known, site)) return `Updates the post already on ${host(site.site)}. If it is live, readers see the change straight away.`;
    return `Goes to: ${host(site.site)}, ${site.publish ? "live" : "as a draft"}${known ? `. An older copy is on ${host(known.site)}` : ""}`;
  } catch (err) {
    return (err as Error).message;
  }
}

export function sentPostFrom(seo: unknown): SentPost | null {
  const p = (seo as { site_post?: Partial<SentPost> } | null)?.site_post;
  return p &&
    typeof p === "object" &&
    (p.kind === "wordpress" || p.kind === "custom") &&
    (typeof p.post_id === "number" || typeof p.post_id === "string") &&
    typeof p.site === "string" &&
    typeof p.content_hash === "string"
    ? (p as SentPost)
    : null;
}

const NOT_LIVE: Record<string, string> = { private: "private", pending: "waiting for review", future: "scheduled" };

// Only a live post counts as published. A practice run keeps its planned time so it can be sent for real.
export function articleOutcome(
  r: SendResult | null,
  title: string,
): { status: "approved" | "published"; clearSchedule: boolean; published_at: string | null; summary: string } {
  if (!r) {
    const summary = `Practice run: nothing was sent. Connect a website to publish "${title}", or copy it from the Campaigns page.`;
    return { status: "approved", clearSchedule: false, published_at: null, summary };
  }
  const { status, url, kind } = r.post;
  const at = kind === "wordpress" ? "in WordPress" : "on your website";
  if (r.live_at) {
    return { status: "published", clearSchedule: true, published_at: r.live_at, summary: `"${title}" is ${r.created ? "" : "updated and "}live. Live at ${url}` };
  }
  const summary =
    status === "draft"
      ? `${r.created ? "Saved as a draft" : "Updated the draft"} ${at}: "${title}". Publish it there when it is ready${url ? `: ${url}` : "."}`
      : `"${title}" is ${at} but not live. It is ${NOT_LIVE[status] ?? status} there${url ? `: ${url}` : "."}`;
  return { status: "approved", clearSchedule: true, published_at: null, summary };
}

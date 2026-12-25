// What every website connector shares: the article, what the app remembers after sending it, and errors.
import { createHash } from "node:crypto";

export type Article = { title: string; html: string; slug: string; seo_title: string; meta_description: string; focus_keyword: string };

// noReply: the site gave no clear answer, so an article may or may not have been saved.
export type SiteErrorKind = "login" | "permission" | "missing" | "deleted" | "blocked" | "noReply" | "other";

export class SiteError extends Error {
  kind: SiteErrorKind;
  constructor(kind: SiteErrorKind, message: string) {
    super(message);
    this.name = "SiteError";
    this.kind = kind;
  }
}

export const isNoReply = (err: unknown) => err instanceof SiteError && err.kind === "noReply";

export type SiteKind = "wordpress" | "custom";
export const SITE_NAME: Record<SiteKind, string> = { wordpress: "WordPress", custom: "your website" };

// What the app remembers about an article it sent (content_items.seo.site_post). Status "publish" means live.
export type SentPost = { kind: SiteKind; site: string; post_id: number | string; status: string; url: string; content_hash: string; sent_at: string };
export type SendResult = { post: SentPost; created: boolean; live_at: string | null };
export type PostState = { status: string; url: string; live_at: string | null };

// Covers everything the bot writes, so an edit to any of it is noticed. null: the site does not show that field.
export const hashWords = (...fields: (string | null)[]) => createHash("sha256").update(JSON.stringify(fields)).digest("hex");

export const siteMessages = (kind: SiteKind) => {
  const name = SITE_NAME[kind];
  const at = kind === "wordpress" ? "in WordPress" : "on your website";
  return {
    unsure: `${name[0].toUpperCase()}${name.slice(1)} did not give a clear answer, so the article may or may not be there. Check the site before trying again.`,
    edited: `The article was edited ${at}, so it was not sent again and those edits are kept. Make further changes there.`,
    deleted: `The article was deleted ${at}, so it was not sent again. Restore it there first if you want to update it.`,
  };
};

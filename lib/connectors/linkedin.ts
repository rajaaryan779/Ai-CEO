// LinkedIn Posts API, text-only organic post.
// Request shape, headers, 201 + x-restli-id response:
//   https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
// Commentary is "little" text, reserved characters must be backslash-escaped:
//   https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/little-text-format
// Dry run (no network) until LINKEDIN_ACCESS_TOKEN and LINKEDIN_AUTHOR_URN are both set.

const LINKEDIN_VERSION = "202611"; // YYYYMM; bump when LinkedIn sunsets it

export type PostResult =
  | { dry_run: true; would_send: { author: string | null; commentary: string } }
  | { dry_run: false; post_urn: string; url: string };

export const escapeLittle = (text: string) => text.replace(/[|{}@[\]()<>#\\*_~]/g, "\\$&");

export async function postToLinkedIn(text: string): Promise<PostResult> {
  const token = process.env.LINKEDIN_ACCESS_TOKEN;
  const author = process.env.LINKEDIN_AUTHOR_URN; // urn:li:organization:{id} or urn:li:person:{id}
  const commentary = escapeLittle(text);
  if (!token || !author) return { dry_run: true, would_send: { author: author ?? null, commentary } };

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "LinkedIn-Version": LINKEDIN_VERSION,
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      author,
      commentary,
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const urn = res.headers.get("x-restli-id");
  if (res.status !== 201 || !urn) {
    throw new Error(`LinkedIn refused the post (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  return { dry_run: false, post_urn: urn, url: `https://www.linkedin.com/feed/update/${urn}/` };
}

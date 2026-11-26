// Replies in the business's own community space. Dry run only (no network):
// it records what would be posted. Target once the founder picks one
// (docs/departments/marketing.md §13 open question 4): Discord
// (POST /channels/{thread_id}/messages) or Slack Web API chat.postMessage with thread_ts.

export type CommunityResult = { dry_run: true; would_send: { thread: string; text: string } };

export async function postCommunityReply(thread: string, text: string): Promise<CommunityResult> {
  return { dry_run: true, would_send: { thread, text } };
}

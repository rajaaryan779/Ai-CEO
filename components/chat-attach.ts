// "Ask agent" on a document or media item sends it to the agent's chat. The chat may not
// be on screen yet (its tab opens in response), so the item also waits here until a chat
// panel mounts and takes it.

export const ATTACH_CONTEXT_EVENT = "aiceo:attach-context";

type Attachment = { label: string; content: string };
type PendingWindow = { __aiceoPendingAttach?: Attachment | null };

export function takePendingChatAttachment(): Attachment | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as PendingWindow;
  const pending = w.__aiceoPendingAttach ?? null;
  w.__aiceoPendingAttach = null;
  return pending;
}

export function attachAssetToAgentChat(label: string, content: string) {
  if (typeof window === "undefined") return;
  (window as unknown as PendingWindow).__aiceoPendingAttach = { label, content };
  window.dispatchEvent(new CustomEvent(ATTACH_CONTEXT_EVENT, { detail: { label, content } }));
}

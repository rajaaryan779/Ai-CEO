// A practice run keeps a post's planned time, so the scheduler must remember it
// already tried: one try for each planned time. A refused send may be tried again,
// and moving the time asks for a new try.
export type Attempt = { created_at: string; payload: { refused?: unknown } | null };

export function triedAtPlannedTime(attempts: Attempt[], scheduledFor: string): boolean {
  const planned = Date.parse(scheduledFor);
  return attempts.some((a) => !a.payload?.refused && Date.parse(a.created_at) >= planned);
}

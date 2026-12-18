export const TASK_PRIORITIES = ["critical", "high", "medium", "low"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

/**
 * Maps priority to sort rank (lower executes first), matching Paperclip's issueRunPriorityRank.
 */
export function priorityRank(priority: string | null | undefined): number {
  switch (priority) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "low":
      return 3;
    default:
      return 2;
  }
}

export function sortTasksByPriority<T extends { priority?: string | null; created_at?: string | null }>(
  tasks: T[],
): T[] {
  return [...tasks].sort((a, b) => {
    const rankDiff = priorityRank(a.priority) - priorityRank(b.priority);
    if (rankDiff !== 0) return rankDiff;
    const at = a.created_at ? Date.parse(a.created_at) : 0;
    const bt = b.created_at ? Date.parse(b.created_at) : 0;
    return at - bt;
  });
}

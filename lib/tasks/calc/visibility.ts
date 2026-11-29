const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Subtasks (`parent_id` set) are never standalone items in any of the 4
 * views or in Overview counts — only nested inside their parent. This is
 * the one place that filter lives, shared across every view/query.
 */
export function isTopLevelTask(task: { parent_id: string | null }): boolean {
  return task.parent_id === null;
}

export function subtaskProgress(subtasks: { status: string }[]): { done: number; total: number } {
  const done = subtasks.filter((subtask) => subtask.status === "done").length;
  return { done, total: subtasks.length };
}

/**
 * Shared "last 7 days" window for done tasks — the Zoznam "Hotové" section,
 * the Kanban "Hotovo" column and the Projekty groups all hide older
 * completed tasks (they stay in the DB, just out of the active views).
 */
export function isRecentlyCompleted(completedAtISO: string, nowISO: string, days = 7): boolean {
  const completedAt = new Date(completedAtISO).getTime();
  const now = new Date(nowISO).getTime();
  return now - completedAt <= days * MS_PER_DAY;
}

import { addDays, endOfWeek } from "date-fns";

import { parseIsoDateLocal, toLocalISODate } from "@/lib/dates";

export type DueBucket = "dnes" | "zajtra" | "tento-tyzden" | "neskor" | "bez-terminu" | "po-terminu";

// Week starts Monday (life-dashboard-konvencie.md), so a Monday-start week's
// last day is Sunday — on Saturday/Sunday that collapses the "tento-tyzden"
// window to nothing (see isTentoTyzdenBucketAvailable).
function endOfWeekISO(todayISO: string): string {
  return toLocalISODate(endOfWeek(parseIsoDateLocal(todayISO), { weekStartsOn: 1 }));
}

function tomorrowISO(todayISO: string): string {
  return toLocalISODate(addDays(parseIsoDateLocal(todayISO), 1));
}

/**
 * "Tento týždeň" spans (zajtra, end of this week]. On Saturday that's
 * (Sunday, Sunday] — empty — and on Sunday the window inverts (next
 * Monday > this Sunday) — also empty. Both collapse to false here without
 * special-casing the weekday, but are worth asserting explicitly (tested
 * for both days) since the UI must hide the bucket as a drop target when
 * it's empty rather than silently accept a self-contradicting drop.
 */
export function isTentoTyzdenBucketAvailable(todayISO: string): boolean {
  // Strict "<", not "<=": when zajtra IS the last day of the week (Saturday)
  // the half-open range (zajtra, endOfWeek] still has zero members.
  return tomorrowISO(todayISO) < endOfWeekISO(todayISO);
}

/**
 * Classifies an already status-filtered (not `done`), top-level task by due
 * date. Assumes the caller has already excluded done tasks (§6 of the F3
 * plan — done tasks go through `isRecentlyCompleted`, not this function) and
 * subtasks (`isTopLevelTask`).
 */
export function dueBucketFor(task: { due_date: string | null }, todayISO: string): DueBucket {
  if (task.due_date === null) return "bez-terminu";
  if (task.due_date < todayISO) return "po-terminu";
  if (task.due_date === todayISO) return "dnes";

  const tomorrow = tomorrowISO(todayISO);
  if (task.due_date === tomorrow) return "zajtra";

  if (isTentoTyzdenBucketAvailable(todayISO) && task.due_date <= endOfWeekISO(todayISO)) return "tento-tyzden";
  return "neskor";
}

/**
 * Inverse of `dueBucketFor` — the representative due date to assign when a
 * task is dragged into a Zoznam date group. "po-terminu" is never a drop
 * target (the UI disables it) and has no entry here.
 */
export function dateForBucketDrop(bucket: Exclude<DueBucket, "po-terminu">, todayISO: string): string | null {
  switch (bucket) {
    case "dnes":
      return todayISO;
    case "zajtra":
      return tomorrowISO(todayISO);
    case "tento-tyzden":
      return endOfWeekISO(todayISO);
    case "neskor":
      return toLocalISODate(addDays(parseIsoDateLocal(endOfWeekISO(todayISO)), 1));
    case "bez-terminu":
      return null;
  }
}

type BucketedTask = { id: string; due_date: string | null; position: string };

/** Groups already-filtered (not done, top-level) tasks by due bucket, sorted by `position` within each group. */
export function groupTasksByBucket<T extends BucketedTask>(
  tasks: T[],
  todayISO: string,
): Record<DueBucket, T[]> {
  const groups: Record<DueBucket, T[]> = {
    dnes: [],
    zajtra: [],
    "tento-tyzden": [],
    neskor: [],
    "bez-terminu": [],
    "po-terminu": [],
  };

  for (const task of tasks) {
    groups[dueBucketFor(task, todayISO)].push(task);
  }

  for (const bucket of Object.keys(groups) as DueBucket[]) {
    groups[bucket].sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  }

  return groups;
}

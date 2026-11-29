import { isTopLevelTask } from "@/lib/tasks/calc/visibility";

export type GoalProgressRatios = {
  milestonesRatio: number | null;
  tasksRatio: number | null;
  /** 0-1 ratio, already averaged across linked habits by the caller (lib/goals/queries.ts) — see F4 plan §8. */
  habitsAdherenceRatio: number | null;
  /** 0-1 saved over target across linked savings goals (F6, `savingsGoalsRatio`); absent = none linked. */
  savingsRatio?: number | null;
};

/**
 * Weights BETWEEN categories (milestones/tasks/habits), not between
 * individual items within a category — matches the spec's own wording
 * ("weights editable, default equal across what's linked"). A future
 * `savings` category (F6) slots in here without changing this shape.
 */
export type GoalProgressWeights = {
  milestones?: number;
  tasks?: number;
  habits?: number;
  savings?: number;
};

/** `null` when there are no milestones at all — nothing to feed into the weighted average. */
export function milestonesCompletionRatio(milestones: { done: boolean }[]): number | null {
  if (milestones.length === 0) return null;
  const done = milestones.filter((milestone) => milestone.done).length;
  return done / milestones.length;
}

/**
 * Only top-level tasks count (same `isTopLevelTask` filter Overview uses
 * for its own counts) — subtasks are never standalone, so they should
 * not silently inflate or dilute a goal's task-completion ratio either.
 */
export function linkedTasksCompletionRatio(tasks: { status: string; parent_id: string | null }[]): number | null {
  const topLevel = tasks.filter(isTopLevelTask);
  if (topLevel.length === 0) return null;
  const done = topLevel.filter((task) => task.status === "done").length;
  return done / topLevel.length;
}

/**
 * Weighted average of whichever ratios are present (each 0-1), as a
 * rounded 0-100 percent. A `null` ratio means "nothing linked in that
 * category" and is excluded entirely — not treated as 0. Without
 * `weights`, the present categories split evenly; with `weights`, only
 * the weights for categories that are actually present are normalized to
 * sum to 1 (a weight set for an absent category is ignored).
 */
export function computeGoalProgressPercent(ratios: GoalProgressRatios, weights?: GoalProgressWeights): number {
  const entries: { key: keyof GoalProgressWeights; ratio: number }[] = [];
  if (ratios.milestonesRatio !== null) entries.push({ key: "milestones", ratio: ratios.milestonesRatio });
  if (ratios.tasksRatio !== null) entries.push({ key: "tasks", ratio: ratios.tasksRatio });
  if (ratios.habitsAdherenceRatio !== null) entries.push({ key: "habits", ratio: ratios.habitsAdherenceRatio });
  if (ratios.savingsRatio != null) entries.push({ key: "savings", ratio: ratios.savingsRatio });

  if (entries.length === 0) return 0;

  const equalAverage = () => entries.reduce((sum, entry) => sum + entry.ratio, 0) / entries.length;

  if (!weights) return Math.round(equalAverage() * 100);

  const rawWeights = entries.map((entry) => weights[entry.key] ?? 0);
  const totalWeight = rawWeights.reduce((sum, weight) => sum + weight, 0);
  // Degenerate weights (e.g. all zero, or none set for the present categories) fall back to an equal split.
  if (totalWeight <= 0) return Math.round(equalAverage() * 100);

  const weightedAverage = entries.reduce(
    (sum, entry, index) => sum + entry.ratio * (rawWeights[index] / totalWeight),
    0,
  );
  return Math.round(weightedAverage * 100);
}

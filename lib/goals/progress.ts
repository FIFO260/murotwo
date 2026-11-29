import {
  computeGoalProgressPercent,
  linkedTasksCompletionRatio,
  milestonesCompletionRatio,
} from "@/lib/goals/calc/progress";
import { savingsGoalsRatio } from "@/lib/finance/calc/savings";
import type { GoalWithLinks } from "@/types/goals";

/**
 * Bridges a `GoalWithLinks` (milestones + linked tasks/habits, however
 * they were fetched — real query or mock) into the pure ratio functions'
 * expected inputs, then weights them. Shared by lib/goals/queries.ts
 * (Overview's getGoalsProgress) and components/goals/GoalsPageContent.tsx
 * (live recompute on milestone toggle) so the composition logic exists
 * exactly once.
 */
export function computeGoalPercent(goal: GoalWithLinks): number {
  if (goal.progressMode === "manual") return goal.manualProgressPercent ?? 0;

  const milestonesRatio = milestonesCompletionRatio(goal.milestones);
  const tasksRatio =
    goal.linkedTasks.length === 0
      ? null
      : linkedTasksCompletionRatio(goal.linkedTasks.map((task) => ({ status: task.status, parent_id: task.parentId })));
  const habitsAdherenceRatio =
    goal.linkedHabits.length === 0
      ? null
      : goal.linkedHabits.reduce((sum, habit) => sum + habit.adherencePercent, 0) / goal.linkedHabits.length / 100;

  return computeGoalProgressPercent(
    { milestonesRatio, tasksRatio, habitsAdherenceRatio, savingsRatio: savingsGoalsRatio(goal.linkedSavings) },
    goal.progressWeights ?? undefined,
  );
}

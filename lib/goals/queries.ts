import "server-only";

import { connection } from "next/server";

import { getLinkedSavingsByGoalId } from "@/lib/finance/savings/queries";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { adherencePercent, adherenceWindowStartISO } from "@/lib/habits/calc/adherence";
import { habitStartDateISO, toHabitFrequency } from "@/lib/habits/calc/frequency";
import { computeGoalPercent } from "@/lib/goals/progress";
import { createClient } from "@/lib/supabase/server";
import type { GoalArea } from "@/lib/goals/areas";
import type { GoalProgressWeights } from "@/lib/goals/calc/progress";
import type { Tables } from "@/lib/types/database";
import type { GoalProgress } from "@/types/overview";
import type { Goal, GoalWithLinks } from "@/types/goals";

type GoalRow = Tables<"goals">;

function toGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    area: row.area as GoalArea,
    deadline: row.deadline,
    status: row.status as Goal["status"],
    icon: row.icon,
    color: row.color,
    progressMode: row.progress_mode as Goal["progressMode"],
    manualProgressPercent: row.manual_progress_percent,
    progressWeights: (row.progress_weights as GoalProgressWeights | null) ?? null,
  };
}

/** Lightweight goal list (no milestones/links) — for pickers like HabitFormDialog's goal select. */
export async function getGoalsForUser(): Promise<Goal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").select("*").order("name", { ascending: true });
  if (error) throw error;
  return data.map(toGoal);
}

/**
 * Every goal for the current user with its milestones and linked
 * tasks/habits — a single-user app, so (same as lib/tasks/queries.ts)
 * this fetches everything and callers filter/compose in memory rather
 * than issuing a query per goal. `linkedHabits[].adherencePercent` is the
 * real F4 plan §8 computation: each habit's own 30-day window, floored at
 * its own `habitStartDateISO` — never one shared window for every habit.
 */
export async function getGoalsWithLinksForUser(): Promise<GoalWithLinks[]> {
  const supabase = await createClient();
  const todayISO = toLocalISODate(todayInTimeZone());

  const [
    { data: goalRows, error: goalsError },
    { data: milestoneRows, error: milestonesError },
    { data: taskRows, error: tasksError },
    { data: habitRows, error: habitsError },
  ] = await Promise.all([
    supabase.from("goals").select("*").order("created_at", { ascending: true }),
    supabase.from("goal_milestones").select("*").order("due_date", { ascending: true }),
    supabase.from("tasks").select("id, title, status, parent_id, goal_id").not("goal_id", "is", null),
    supabase.from("habits").select("*").not("goal_id", "is", null).eq("archived", false),
  ]);

  if (goalsError) throw goalsError;
  if (milestonesError) throw milestonesError;
  if (tasksError) throw tasksError;
  if (habitsError) throw habitsError;

  const linkedSavings = await getLinkedSavingsByGoalId();
  const habitIds = (habitRows ?? []).map((habit) => habit.id);
  const { data: logRows, error: logsError } =
    habitIds.length === 0
      ? { data: [], error: null }
      : await supabase.from("habit_logs").select("*").in("habit_id", habitIds);
  if (logsError) throw logsError;

  return (goalRows ?? []).map((goalRow) => {
    const linkedHabits = (habitRows ?? [])
      .filter((habit) => habit.goal_id === goalRow.id)
      .map((habit) => {
        const frequency = toHabitFrequency(habit);
        const logs = (logRows ?? [])
          .filter((log) => log.habit_id === habit.id)
          .map((log) => ({ date: log.date, count: log.count }));
        const habitStart = habitStartDateISO(habit.created_at, logs);
        const windowStart = adherenceWindowStartISO(habitStart, todayISO, 30);
        return {
          id: habit.id,
          name: habit.name,
          adherencePercent: adherencePercent(frequency, habit.target_count, logs, windowStart, todayISO),
        };
      });

    return {
      ...toGoal(goalRow),
      milestones: (milestoneRows ?? [])
        .filter((milestone) => milestone.goal_id === goalRow.id)
        .map((milestone) => ({
          id: milestone.id,
          title: milestone.title,
          dueDate: milestone.due_date,
          done: milestone.done,
        })),
      linkedTasks: (taskRows ?? [])
        .filter((task) => task.goal_id === goalRow.id)
        .map((task) => ({ id: task.id, title: task.title, status: task.status, parentId: task.parent_id })),
      linkedHabits,
      linkedSavings: linkedSavings.get(goalRow.id) ?? [],
    };
  });
}

/**
 * Overview card data — top 4 active goals by nearest deadline (undated
 * goals last). `targetDate` is nullable (F4 plan §8) since a goal without
 * a deadline is legitimate.
 */
export async function getGoalsProgress(): Promise<GoalProgress[]> {
  await connection();
  const goals = await getGoalsWithLinksForUser();

  return goals
    .filter((goal) => goal.status === "active")
    .sort((a, b) => {
      if (a.deadline === null && b.deadline === null) return 0;
      if (a.deadline === null) return 1;
      if (b.deadline === null) return -1;
      return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
    })
    .slice(0, 4)
    .map((goal) => ({ id: goal.id, label: goal.name, percent: computeGoalPercent(goal), targetDate: goal.deadline }));
}

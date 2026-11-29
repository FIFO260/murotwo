import "server-only";

import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import {
  effectiveDailyTarget,
  isDaySatisfied,
  isHabitRelevantToday,
  startOfWeekISO,
  toHabitFrequency,
  endOfWeekISO,
  type HabitLog,
} from "@/lib/habits/calc/frequency";
import { currentStreak } from "@/lib/habits/calc/streak";
import type { Tables } from "@/lib/types/database";
import type { HabitToday } from "@/types/overview";
import type { Habit, HabitWithLogs } from "@/types/habits";

type HabitRow = Tables<"habits">;
type HabitLogRow = Tables<"habit_logs">;

function toHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    frequency: toHabitFrequency(row),
    targetCount: row.target_count,
    targetUnit: row.target_unit,
    goalId: row.goal_id,
    archived: row.archived,
    createdAt: row.created_at,
  };
}

function toHabitLog(row: HabitLogRow): HabitLog {
  return { date: row.date, count: row.count };
}

/** Every habit for the current user, oldest first — archived included; callers filter as needed. */
export async function getHabitsForUser(): Promise<Habit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("habits").select("*").order("created_at", { ascending: true });
  if (error) throw error;
  return data.map(toHabit);
}

/** Every log row for the current user's habits — RLS already scopes this to their own habits. */
export async function getHabitLogsForUser(): Promise<HabitLogRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("habit_logs").select("*");
  if (error) throw error;
  return data;
}

export async function getHabitsWithLogsForUser(): Promise<HabitWithLogs[]> {
  const [habits, logs] = await Promise.all([getHabitsForUser(), getHabitLogsForUser()]);
  return habits.map((habit) => ({
    ...habit,
    logs: logs.filter((log) => log.habit_id === habit.id).map(toHabitLog),
  }));
}

/**
 * Overview card + command palette data — filtered to habits actually
 * relevant today (F4 plan §8): `specific_weekdays` only on its scheduled
 * day, `times_per_week` until this week's target is already met, `daily`
 * always. Archived habits never appear.
 */
export async function getHabitsToday(): Promise<HabitToday[]> {
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());
  const weekStart = startOfWeekISO(todayISO);
  const weekEnd = endOfWeekISO(todayISO);

  const habits = await getHabitsWithLogsForUser();

  return habits
    .filter((habit) => !habit.archived)
    .filter((habit) => {
      const logsThisWeek = habit.logs.filter((log) => log.date >= weekStart && log.date <= weekEnd);
      return isHabitRelevantToday(habit.frequency, habit.targetCount, logsThisWeek, todayISO);
    })
    .map((habit) => {
      const target = effectiveDailyTarget(habit.targetCount);
      const todayLog = habit.logs.find((log) => log.date === todayISO);
      return {
        id: habit.id,
        label: habit.name,
        streak: currentStreak(habit.frequency, habit.targetCount, habit.logs, todayISO),
        doneToday: isDaySatisfied(target, todayLog),
        targetCount: habit.targetCount,
        todayCount: todayLog?.count ?? 0,
        targetUnit: habit.targetUnit,
        frequency: habit.frequency,
      };
    });
}

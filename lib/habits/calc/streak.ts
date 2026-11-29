import { addDays, subDays } from "date-fns";

import { parseIsoDateLocal, toLocalISODate } from "@/lib/dates";
import {
  effectiveDailyTarget,
  endOfWeekISO,
  habitStartDateISO,
  isDaySatisfied,
  isScheduledDay,
  startOfWeekISO,
  type HabitFrequency,
  type HabitLog,
} from "@/lib/habits/calc/frequency";

function dayBeforeISO(dateISO: string): string {
  return toLocalISODate(subDays(parseIsoDateLocal(dateISO), 1));
}

function dayAfterISO(dateISO: string): string {
  return toLocalISODate(addDays(parseIsoDateLocal(dateISO), 1));
}

function weekAfterStartISO(weekStartISO: string): string {
  return toLocalISODate(addDays(parseIsoDateLocal(weekStartISO), 7));
}

function logsByDate(logs: HabitLog[]): Map<string, HabitLog> {
  const map = new Map<string, HabitLog>();
  for (const log of logs) map.set(log.date, log);
  return map;
}

function satisfiedDaysInRange(logs: HabitLog[], startISO: string, endISO: string, target: number): number {
  let count = 0;
  for (const log of logs) {
    if (log.date >= startISO && log.date <= endISO && isDaySatisfied(target, log)) count++;
  }
  return count;
}

/**
 * Current streak, walking backward from `todayISO`. For day-unit
 * frequencies (`daily`/`specific_weekdays`) the unit is a day; for
 * `times_per_week` the unit is an ISO week that reached its target count
 * of satisfied days. An unscheduled day (`specific_weekdays` only) is
 * transparent — it neither breaks nor extends the streak.
 *
 * The current, not-yet-closed unit (today, or this week) never breaks the
 * streak — it either extends it (already met) or is skipped without
 * effect (not yet met, but still pending; see the F4 plan §5 trade-off).
 * The walk terminates the first time it hits a *closed* (past) unit that
 * failed, which happens quickly once logged history runs out — no
 * explicit lower bound needed.
 */
export function currentStreak(
  frequency: HabitFrequency,
  targetCount: number | null,
  logs: HabitLog[],
  todayISO: string,
): number {
  const target = effectiveDailyTarget(targetCount);

  if (frequency.type === "times_per_week") {
    let streak = 0;
    let weekEnd = endOfWeekISO(todayISO);
    let isCurrentUnit = true;

    for (;;) {
      const weekStart = startOfWeekISO(weekEnd);
      const weekMet = satisfiedDaysInRange(logs, weekStart, weekEnd, target) >= frequency.timesPerWeek;

      if (weekMet) {
        streak += 1;
      } else if (!isCurrentUnit) {
        break;
      }

      weekEnd = dayBeforeISO(weekStart);
      isCurrentUnit = false;
    }

    return streak;
  }

  const byDate = logsByDate(logs);
  let streak = 0;
  let day = todayISO;
  let isCurrentUnit = true;

  for (;;) {
    if (isScheduledDay(frequency, day)) {
      const satisfied = isDaySatisfied(target, byDate.get(day));
      if (satisfied) {
        streak += 1;
      } else if (!isCurrentUnit) {
        break;
      }
    }

    day = dayBeforeISO(day);
    isCurrentUnit = false;
  }

  return streak;
}

/**
 * Longest streak ever, scanning forward from
 * `habitStartDateISO(createdAtISO, logs)` — **not** raw `createdAtISO` —
 * through `todayISO`, tracking the running length and its maximum. Using
 * `habitStartDateISO` means a log backfilled to a day before the habit's
 * `created_at` (the owner logging a habit he already had the habit of doing)
 * is still scanned instead of silently skipped.
 *
 * No separate "today is pending" rule is needed here the way `currentStreak`
 * has one: the running maximum is captured the moment a run extends, so
 * an unfinished today only resets `running` to 0 at the very last step —
 * it can never erase a max already recorded for the days before it.
 */
export function longestStreak(
  frequency: HabitFrequency,
  targetCount: number | null,
  logs: HabitLog[],
  createdAtISO: string,
  todayISO: string,
): number {
  const target = effectiveDailyTarget(targetCount);
  const startISO = habitStartDateISO(createdAtISO, logs);

  if (frequency.type === "times_per_week") {
    let longest = 0;
    let running = 0;
    let weekStart = startOfWeekISO(startISO);
    const lastWeekStart = startOfWeekISO(todayISO);

    for (;;) {
      const weekEnd = endOfWeekISO(weekStart);
      const weekMet = satisfiedDaysInRange(logs, weekStart, weekEnd, target) >= frequency.timesPerWeek;

      if (weekMet) {
        running += 1;
        if (running > longest) longest = running;
      } else {
        running = 0;
      }

      if (weekStart === lastWeekStart) break;
      weekStart = weekAfterStartISO(weekStart);
    }

    return longest;
  }

  const byDate = logsByDate(logs);
  let longest = 0;
  let running = 0;
  let day = startISO;

  for (;;) {
    if (isScheduledDay(frequency, day)) {
      if (isDaySatisfied(target, byDate.get(day))) {
        running += 1;
        if (running > longest) longest = running;
      } else {
        running = 0;
      }
    }

    if (day === todayISO) break;
    day = dayAfterISO(day);
  }

  return longest;
}

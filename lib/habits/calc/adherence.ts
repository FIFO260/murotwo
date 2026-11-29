import { addDays, subDays } from "date-fns";

import { daysBetweenISO, parseIsoDateLocal, toLocalISODate } from "@/lib/dates";
import {
  effectiveDailyTarget,
  isDaySatisfied,
  isScheduledDay,
  type HabitFrequency,
  type HabitLog,
} from "@/lib/habits/calc/frequency";

function dayAfterISO(dateISO: string): string {
  return toLocalISODate(addDays(parseIsoDateLocal(dateISO), 1));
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
 * Adherence over an arbitrary [windowStartISO, windowEndISO] window
 * (inclusive both ends) — works over any span, not just whole weeks, so
 * a 30-day window that doesn't line up with ISO week boundaries is fine
 * for `times_per_week` too:
 * - `daily`: satisfied days / total days in window.
 * - `specific_weekdays`: satisfied scheduled days / scheduled days in
 *   window — unscheduled days count in neither the numerator nor the
 *   denominator. A window with zero scheduled days (e.g. a 1-day window
 *   that happens to fall on a day this habit never runs) is vacuously
 *   100% — nothing was required of it.
 * - `times_per_week`: converts the weekly target to a daily rate
 *   (timesPerWeek / 7) and compares it to the actual rate of satisfied
 *   days in the window, capped at 100.
 */
export function adherencePercent(
  frequency: HabitFrequency,
  targetCount: number | null,
  logs: HabitLog[],
  windowStartISO: string,
  windowEndISO: string,
): number {
  const target = effectiveDailyTarget(targetCount);
  const totalDays = daysBetweenISO(windowStartISO, windowEndISO) + 1;
  if (totalDays <= 0) return 100;

  if (frequency.type === "times_per_week") {
    const satisfiedDays = satisfiedDaysInRange(logs, windowStartISO, windowEndISO, target);
    const actualRate = satisfiedDays / totalDays;
    const targetRate = frequency.timesPerWeek / 7;
    return Math.min(100, Math.round((actualRate / targetRate) * 100));
  }

  const byDate = logsByDate(logs);
  let scheduledDays = 0;
  let satisfiedScheduledDays = 0;
  let day = windowStartISO;

  for (;;) {
    if (isScheduledDay(frequency, day)) {
      scheduledDays += 1;
      if (isDaySatisfied(target, byDate.get(day))) satisfiedScheduledDays += 1;
    }
    if (day === windowEndISO) break;
    day = dayAfterISO(day);
  }

  if (scheduledDays === 0) return 100;
  return Math.round((satisfiedScheduledDays / scheduledDays) * 100);
}

/**
 * Floors a trailing `windowDays`-day adherence window at the habit's
 * actual start — never earlier than `habitStartISO` (itself
 * `habitStartDateISO(createdAtISO, logs)`, see frequency.ts). Without
 * this, a habit linked to a goal the same week it was created would get
 * its 30-day adherence computed against ~27 days it couldn't possibly
 * have logged, dragging the goal's progress down for no fault of the
 * habit's.
 */
export function adherenceWindowStartISO(habitStartISO: string, todayISO: string, windowDays = 30): string {
  const naiveStart = toLocalISODate(subDays(parseIsoDateLocal(todayISO), windowDays - 1));
  return naiveStart > habitStartISO ? naiveStart : habitStartISO;
}

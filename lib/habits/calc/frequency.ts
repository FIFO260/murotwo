import { endOfWeek, getISODay, startOfWeek } from "date-fns";

import { parseIsoDateLocal, toLocalISODate, toLocalISODateFromInstant } from "@/lib/dates";

/** `weekdays`: ISO day of week, 1=Monday..7=Sunday (date-fns `getISODay` convention, not JS `Date.getDay()`'s 0=Sunday). */
export type HabitFrequency =
  | { type: "daily" }
  | { type: "times_per_week"; timesPerWeek: number }
  | { type: "specific_weekdays"; weekdays: number[] };

export type HabitLog = { date: string; count: number };

/**
 * Maps the habits table's flat `frequency_type`/`frequency_times_per_week`/
 * `frequency_weekdays` columns onto the typed union above — the one place
 * that conversion happens, so queries.ts never duplicates it.
 */
export function toHabitFrequency(row: {
  frequency_type: string;
  frequency_times_per_week: number | null;
  frequency_weekdays: number[] | null;
}): HabitFrequency {
  if (row.frequency_type === "times_per_week") {
    return { type: "times_per_week", timesPerWeek: row.frequency_times_per_week ?? 1 };
  }
  if (row.frequency_type === "specific_weekdays") {
    return { type: "specific_weekdays", weekdays: row.frequency_weekdays ?? [] };
  }
  return { type: "daily" };
}

// Monday-start ISO week — same convention as lib/tasks/calc/buckets.ts.
// Exported so streak/adherence/heatmap math (all week-aware for
// times_per_week) share one definition instead of re-deriving it.
export function startOfWeekISO(dateISO: string): string {
  return toLocalISODate(startOfWeek(parseIsoDateLocal(dateISO), { weekStartsOn: 1 }));
}

export function endOfWeekISO(dateISO: string): string {
  return toLocalISODate(endOfWeek(parseIsoDateLocal(dateISO), { weekStartsOn: 1 }));
}

/** Whether `dateISO` is a day this habit is meant to run — `daily`/`times_per_week` have no fixed days. */
export function isScheduledDay(frequency: HabitFrequency, dateISO: string): boolean {
  if (frequency.type !== "specific_weekdays") return true;
  return frequency.weekdays.includes(getISODay(parseIsoDateLocal(dateISO)));
}

/** A habit with no numeric target is a plain boolean habit — any check-in (count >= 1) satisfies it. */
export function effectiveDailyTarget(targetCount: number | null): number {
  return targetCount ?? 1;
}

export function isDaySatisfied(target: number, log: HabitLog | undefined): boolean {
  return (log?.count ?? 0) >= target;
}

/**
 * Earliest real day of this habit's history — min(created_at, earliest
 * log date). Backfilled logs can predate `created_at` (the owner logging a
 * habit he'd already been doing before adding it to the app) — streak,
 * heatmap and goal-progress-adherence math all anchor on this instead of
 * raw `created_at`, or a backfilled day earlier than creation would never
 * be scanned.
 */
export function habitStartDateISO(createdAtISO: string, logs: HabitLog[]): string {
  let earliest = toLocalISODateFromInstant(createdAtISO);
  for (const log of logs) {
    if (log.date < earliest) earliest = log.date;
  }
  return earliest;
}

/**
 * Whether a habit belongs in "today's" check-in surfaces (Overview card,
 * command palette) — `daily` always does, `specific_weekdays` only on its
 * scheduled days, and `times_per_week` every day of the current ISO week
 * until that week's target is already met (then it drops out for the
 * rest of the week instead of nagging after the goal is reached). `logs`
 * only needs to cover the current ISO week — entries outside it are
 * ignored.
 */
export function isHabitRelevantToday(
  frequency: HabitFrequency,
  targetCount: number | null,
  logs: HabitLog[],
  todayISO: string,
): boolean {
  if (frequency.type === "specific_weekdays") return isScheduledDay(frequency, todayISO);
  if (frequency.type === "daily") return true;

  const target = effectiveDailyTarget(targetCount);
  const weekStart = startOfWeekISO(todayISO);
  const weekEnd = endOfWeekISO(todayISO);
  const satisfiedDaysThisWeek = logs.filter(
    (log) => log.date >= weekStart && log.date <= weekEnd && isDaySatisfied(target, log),
  ).length;

  return satisfiedDaysThisWeek < frequency.timesPerWeek;
}

const WEEKDAY_LABELS_SK: Record<number, string> = {
  1: "Po",
  2: "Ut",
  3: "St",
  4: "Št",
  5: "Pi",
  6: "So",
  7: "Ne",
};

/** Human-readable Slovak frequency label, same role as `describeRruleSk` for tasks' rrule. */
export function describeFrequencySk(frequency: HabitFrequency): string {
  if (frequency.type === "daily") return "Denne";
  if (frequency.type === "times_per_week") return `${frequency.timesPerWeek}× týždenne`;

  const sortedWeekdays = [...frequency.weekdays].sort((a, b) => a - b);
  return sortedWeekdays.map((day) => WEEKDAY_LABELS_SK[day]).join(", ");
}

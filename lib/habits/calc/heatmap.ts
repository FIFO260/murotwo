import { addDays, subDays } from "date-fns";

import { parseIsoDateLocal, toLocalISODate } from "@/lib/dates";
import {
  effectiveDailyTarget,
  habitStartDateISO,
  isDaySatisfied,
  isScheduledDay,
  type HabitFrequency,
  type HabitLog,
} from "@/lib/habits/calc/frequency";

export type HeatmapDay = {
  date: string;
  count: number;
  satisfied: boolean;
  /** Whether this habit runs on this day at all — `specific_weekdays` only; always true otherwise. */
  scheduled: boolean;
  /** Before the habit's actual start (`habitStartDateISO`) — render as empty/out-of-range, not "missed". */
  beforeStart: boolean;
};

// 53 weeks x 7 days — a GitHub-style year grid, always a whole number of weeks.
const HEATMAP_DAYS = 371;

/**
 * 371 trailing days (oldest first) for a GitHub-style yearly heatmap.
 * `beforeStart` is computed from `habitStartDateISO(createdAtISO, logs)`,
 * not raw `createdAtISO` — a day with a log backfilled to before the
 * habit's nominal creation date must render as real data, not as
 * "before this habit existed".
 */
export function buildYearHeatmap(
  frequency: HabitFrequency,
  targetCount: number | null,
  logs: HabitLog[],
  createdAtISO: string,
  todayISO: string,
): HeatmapDay[] {
  const target = effectiveDailyTarget(targetCount);
  const startISO = habitStartDateISO(createdAtISO, logs);
  const byDate = new Map(logs.map((log) => [log.date, log]));
  const firstDay = toLocalISODate(subDays(parseIsoDateLocal(todayISO), HEATMAP_DAYS - 1));

  const days: HeatmapDay[] = [];
  let day = firstDay;

  for (let i = 0; i < HEATMAP_DAYS; i++) {
    const log = byDate.get(day);
    days.push({
      date: day,
      count: log?.count ?? 0,
      satisfied: isDaySatisfied(target, log),
      scheduled: isScheduledDay(frequency, day),
      beforeStart: day < startISO,
    });
    day = toLocalISODate(addDays(parseIsoDateLocal(day), 1));
  }

  return days;
}

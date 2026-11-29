import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { MINUTES_PER_DAY, instantToWall } from "@/lib/calendar/time";
import type { DayRange } from "@/lib/calendar/calc/view-range";

/** The shape every layout function needs — own, external and task items all provide it. */
export type TimedSpan = {
  id: string;
  title: string;
  allDay: boolean;
  startAt: string | null;
  endAt: string | null;
  startDate: string | null;
  endDate: string | null;
};

export type DaySegment = {
  id: string;
  dayISO: string;
  /** Wall-clock minutes since local midnight; `endMinutes` may be 1440 (runs to midnight). */
  startMinutes: number;
  endMinutes: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

/**
 * Splits a timed item into one segment per local day it touches, for the
 * week/day time grid. Positions are wall-clock minutes, so on the fall-back
 * night a 01:00–04:00 event spans three grid hours (like Google Calendar)
 * even though four real hours pass. An end exactly at midnight closes the
 * previous day at 1440 rather than adding an empty segment. All-day items
 * have no segments — they live in the "Celý deň" row.
 */
export function splitIntoDaySegments(item: TimedSpan, range?: DayRange): DaySegment[] {
  if (item.allDay) return [];
  const start = instantToWall(item.startAt!);
  const end = instantToWall(item.endAt!);

  let lastDay = end.dateISO;
  let lastEnd = end.minutes;
  if (end.minutes === 0 && end.dateISO > start.dateISO) {
    lastDay = addDaysISO(end.dateISO, -1);
    lastEnd = MINUTES_PER_DAY;
  }

  const segments: DaySegment[] = [];
  const dayCount = daysBetweenISO(start.dateISO, lastDay);
  for (let offset = 0; offset <= dayCount; offset++) {
    const dayISO = addDaysISO(start.dateISO, offset);
    if (range && (dayISO < range.startISO || dayISO >= range.endISO)) continue;
    segments.push({
      id: item.id,
      dayISO,
      startMinutes: offset === 0 ? start.minutes : 0,
      endMinutes: offset === dayCount ? lastEnd : MINUTES_PER_DAY,
      continuesBefore: offset > 0,
      continuesAfter: offset < dayCount,
    });
  }
  return segments;
}

/**
 * The local days an item covers, as [firstDayISO, lastDayISO] inclusive —
 * all-day items by their dates (exclusive end), timed ones by their
 * wall-clock start/end (an end at exactly midnight doesn't count that day).
 */
export function coveredDays(item: TimedSpan): [string, string] {
  if (item.allDay) return [item.startDate!, addDaysISO(item.endDate!, -1)];
  const start = instantToWall(item.startAt!);
  const end = instantToWall(item.endAt!);
  const lastDay = end.minutes === 0 && end.dateISO > start.dateISO ? addDaysISO(end.dateISO, -1) : end.dateISO;
  return [start.dateISO, lastDay];
}

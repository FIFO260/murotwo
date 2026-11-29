import { addMonths, startOfMonth, startOfWeek, subMonths } from "date-fns";

import { addDaysISO, parseIsoDateLocal, toLocalISODate } from "@/lib/dates";
import type { CalendarView } from "@/lib/calendar/view";

/** A half-open range of local calendar days: `startISO` inclusive, `endISO` exclusive. */
export type DayRange = {
  startISO: string;
  endISO: string;
};

export const AGENDA_DAYS = 30;
/** Month grid is always 6 full Monday-first weeks, so its height never jumps between months. */
export const MONTH_GRID_DAYS = 42;

function mondayOf(dateISO: string): string {
  return toLocalISODate(startOfWeek(parseIsoDateLocal(dateISO), { weekStartsOn: 1 }));
}

/** The days a view shows around `anchorISO` (any day inside the period). */
export function getViewRange(view: CalendarView, anchorISO: string): DayRange {
  switch (view) {
    case "mesiac": {
      const start = mondayOf(toLocalISODate(startOfMonth(parseIsoDateLocal(anchorISO))));
      return { startISO: start, endISO: addDaysISO(start, MONTH_GRID_DAYS) };
    }
    case "tyzden": {
      const start = mondayOf(anchorISO);
      return { startISO: start, endISO: addDaysISO(start, 7) };
    }
    case "den":
      return { startISO: anchorISO, endISO: addDaysISO(anchorISO, 1) };
    case "agenda":
      return { startISO: anchorISO, endISO: addDaysISO(anchorISO, AGENDA_DAYS) };
  }
}

/** Every day in a range, oldest first. */
export function daysInRange(range: DayRange): string[] {
  const days: string[] = [];
  for (let day = range.startISO; day < range.endISO; day = addDaysISO(day, 1)) days.push(day);
  return days;
}

/** The anchor one period earlier (`direction` -1) or later (+1). Month keeps the day, clamped (31. 1. → 28. 2.). */
export function shiftAnchor(view: CalendarView, anchorISO: string, direction: 1 | -1): string {
  switch (view) {
    case "mesiac":
      return toLocalISODate(addMonths(parseIsoDateLocal(anchorISO), direction));
    case "tyzden":
      return addDaysISO(anchorISO, 7 * direction);
    case "den":
      return addDaysISO(anchorISO, direction);
    case "agenda":
      return addDaysISO(anchorISO, AGENDA_DAYS * direction);
  }
}

/** External sources are cached for one month back to six months ahead of today. */
export function syncWindow(todayISO: string): DayRange {
  const today = parseIsoDateLocal(todayISO);
  return { startISO: toLocalISODate(subMonths(today, 1)), endISO: toLocalISODate(addMonths(today, 6)) };
}

/** True when the day range `inner` lies fully inside `outer`. */
export function isRangeWithin(inner: DayRange, outer: DayRange): boolean {
  return inner.startISO >= outer.startISO && inner.endISO <= outer.endISO;
}

/** On a phone the week view shows this many days starting at the anchor (shape A7: no horizontal scrolling). */
export const COMPACT_WEEK_DAYS = 3;

/**
 * The range actually drawn: identical to `getViewRange` except the week
 * view on a phone (`compact`), which shows the anchor + the next 2 days
 * rather than a Monday-first week.
 */
export function getVisibleRange(view: CalendarView, anchorISO: string, compact: boolean): DayRange {
  if (compact && view === "tyzden") return { startISO: anchorISO, endISO: addDaysISO(anchorISO, COMPACT_WEEK_DAYS) };
  return getViewRange(view, anchorISO);
}

/** `shiftAnchor`, but the compact week moves by its own 3 days. */
export function shiftVisibleAnchor(view: CalendarView, anchorISO: string, direction: 1 | -1, compact: boolean): string {
  if (compact && view === "tyzden") return addDaysISO(anchorISO, COMPACT_WEEK_DAYS * direction);
  return shiftAnchor(view, anchorISO, direction);
}

/**
 * Days the page loads from the database around `anchorISO`: the month grids
 * of the previous through the next month — every view and the phone week
 * can then move a period or two without a server round-trip; leaving the
 * window triggers a refetch (`isRangeWithin`).
 */
export function dataWindow(anchorISO: string): DayRange {
  const anchor = parseIsoDateLocal(anchorISO);
  return {
    startISO: getViewRange("mesiac", toLocalISODate(subMonths(anchor, 1))).startISO,
    endISO: getViewRange("mesiac", toLocalISODate(addMonths(anchor, 1))).endISO,
  };
}

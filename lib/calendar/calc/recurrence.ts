import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { occurrenceDatesInRange } from "@/lib/rrule";
import { instantToWall, wallTimeToInstant } from "@/lib/calendar/time";
import type { DayRange } from "@/lib/calendar/calc/view-range";

/** An own event as stored — DB-shape independent so the expansion stays a pure function. */
export type OwnEventRecord = {
  id: string;
  allDay: boolean;
  /** Timed events: UTC instants. */
  startAt: string | null;
  endAt: string | null;
  /** All-day events: local dates, `endDate` exclusive. */
  startDate: string | null;
  endDate: string | null;
  /** RFC 5545 rule without DTSTART — the event's own start is the anchor. */
  rrule: string | null;
  /** Local start dates of deleted occurrences. */
  exdates: string[];
};

export type EventOccurrence = {
  eventId: string;
  /** Local start date of this occurrence — the key `exdates` and "delete this occurrence" use. */
  occurrenceDateISO: string;
  allDay: boolean;
  startAt: string | null;
  endAt: string | null;
  startDate: string | null;
  endDate: string | null;
};

/** Half-open overlap of an item with a day range, for both all-day and timed shapes. */
export function overlapsRange(
  item: Pick<EventOccurrence, "allDay" | "startAt" | "endAt" | "startDate" | "endDate">,
  range: DayRange,
): boolean {
  if (item.allDay) return item.startDate! < range.endISO && item.endDate! > range.startISO;
  return item.startAt! < wallTimeToInstant(range.endISO, 0) && item.endAt! > wallTimeToInstant(range.startISO, 0);
}

function singleOccurrence(event: OwnEventRecord): EventOccurrence {
  return {
    eventId: event.id,
    occurrenceDateISO: event.allDay ? event.startDate! : instantToWall(event.startAt!).dateISO,
    allDay: event.allDay,
    startAt: event.startAt,
    endAt: event.endAt,
    startDate: event.startDate,
    endDate: event.endDate,
  };
}

/**
 * Every occurrence of `event` that overlaps `range`. Recurrence is expanded
 * in calendar days (the UTC-midnight technique in lib/rrule.ts), then the
 * event's *wall-clock* start/end time is re-applied to each day and converted
 * to an instant — a weekly 08:00 class stays at 08:00 across both DST
 * changes, while its UTC instant shifts by an hour. Duration is kept in
 * wall-clock terms (whole days + end time), never in milliseconds.
 */
export function expandEvent(event: OwnEventRecord, range: DayRange): EventOccurrence[] {
  if (!event.rrule) {
    const occurrence = singleOccurrence(event);
    return overlapsRange(occurrence, range) ? [occurrence] : [];
  }

  const exdates = new Set(event.exdates);

  if (event.allDay) {
    const durationDays = daysBetweenISO(event.startDate!, event.endDate!);
    // An occurrence starting up to durationDays-1 before the range still reaches into it.
    const from = addDaysISO(range.startISO, -(durationDays - 1));
    return occurrenceDatesInRange(event.rrule, event.startDate!, from, range.endISO)
      .filter((date) => !exdates.has(date))
      .map((date) => ({
        eventId: event.id,
        occurrenceDateISO: date,
        allDay: true,
        startAt: null,
        endAt: null,
        startDate: date,
        endDate: addDaysISO(date, durationDays),
      }));
  }

  const start = instantToWall(event.startAt!);
  const end = instantToWall(event.endAt!);
  const spanDays = daysBetweenISO(start.dateISO, end.dateISO);
  const from = addDaysISO(range.startISO, -spanDays);

  return occurrenceDatesInRange(event.rrule, start.dateISO, from, range.endISO)
    .filter((date) => !exdates.has(date))
    .map((date): EventOccurrence => ({
      eventId: event.id,
      occurrenceDateISO: date,
      allDay: false,
      startAt: wallTimeToInstant(date, start.minutes),
      endAt: wallTimeToInstant(addDaysISO(date, spanDays), end.minutes),
      startDate: null,
      endDate: null,
    }))
    .filter((occurrence) => overlapsRange(occurrence, range));
}

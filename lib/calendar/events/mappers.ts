import type { OwnEvent } from "@/lib/calendar/calc/build";
import type { Tables } from "@/lib/types/database";

export type EventRow = Tables<"events">;

/** DB row → the shape every calendar function works with. */
export function rowToOwnEvent(row: EventRow): OwnEvent {
  return {
    id: row.id,
    title: row.title,
    allDay: row.all_day,
    startAt: row.start_at,
    endAt: row.end_at,
    startDate: row.start_date,
    endDate: row.end_date,
    rrule: row.rrule,
    exdates: row.exdates,
    color: row.color,
    tag: row.tag,
    location: row.location,
    note: row.note,
    checkupId: row.checkup_id,
  };
}

/** Adds an occurrence date to `exdates` once, keeping the list sorted. */
export function withExdate(exdates: string[], occurrenceDateISO: string): string[] {
  return [...new Set([...exdates, occurrenceDateISO])].sort();
}

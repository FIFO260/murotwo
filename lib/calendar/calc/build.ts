import {
  fromExternal,
  fromOwnOccurrence,
  fromTask,
  type CalendarItem,
  type ExternalEventForCalendar,
  type OwnEventDetails,
  type TaskForCalendar,
} from "@/lib/calendar/calc/items";
import { mergeCalendarItems, type CalendarLayers } from "@/lib/calendar/calc/merge";
import { expandEvent, overlapsRange, type OwnEventRecord } from "@/lib/calendar/calc/recurrence";
import type { DayRange } from "@/lib/calendar/calc/view-range";

export type OwnEvent = OwnEventRecord & OwnEventDetails;

export type ExternalCalendarRef = { id: string; name: string; color: string };

/**
 * Everything the calendar draws for `range`: own events expanded, external
 * events and task markers that overlap it, layer switches applied, deduped
 * and sorted. Shared by the server query and the client (mock, optimistic
 * updates) so both always agree.
 */
export function buildCalendarItems(
  input: {
    ownEvents: OwnEvent[];
    external: { event: ExternalEventForCalendar; calendar: ExternalCalendarRef }[];
    tasks: TaskForCalendar[];
  },
  range: DayRange,
  layers: CalendarLayers,
): CalendarItem[] {
  const own = input.ownEvents.flatMap((event) =>
    expandEvent(event, range).map((occurrence) => fromOwnOccurrence(event, occurrence)),
  );
  const external = input.external
    .map(({ event, calendar }) => fromExternal(event, calendar))
    .filter((item) => overlapsRange(item, range));
  const tasks = input.tasks
    .map(fromTask)
    .filter((item): item is CalendarItem => item !== null && overlapsRange(item, range));
  return mergeCalendarItems({ own, external, tasks }, layers);
}

/** Distinct own-event tags, Slovak-sorted — the "Vlastné" sub-layers. */
export function ownEventTags(events: Pick<OwnEvent, "tag">[]): string[] {
  return [...new Set(events.map((event) => event.tag).filter((tag): tag is string => tag !== null))].sort((a, b) =>
    a.localeCompare(b, "sk"),
  );
}

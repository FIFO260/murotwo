import type { OwnEvent } from "@/lib/calendar/calc/build";
import { isEventColorKey } from "@/lib/calendar/colors";
import type { EventFormValues } from "@/lib/calendar/events/schemas";
import { MINUTES_PER_DAY, formatTimeHHmm, instantToWall } from "@/lib/calendar/time";
import { addDaysISO } from "@/lib/dates";

const DEFAULT_START_MINUTES = 9 * 60;
const DEFAULT_DURATION_MINUTES = 60;

/** Initial form values for a click on an empty slot (or "Nová udalosť" with no slot). */
export function slotToFormValues(slot: { dateISO: string; minutes?: number; allDay?: boolean }): EventFormValues {
  const startMinutes = slot.minutes ?? DEFAULT_START_MINUTES;
  const endTotal = startMinutes + DEFAULT_DURATION_MINUTES;
  const crossesMidnight = endTotal >= MINUTES_PER_DAY;
  return {
    title: "",
    allDay: slot.allDay ?? false,
    startDate: slot.dateISO,
    startTime: formatTimeHHmm(startMinutes),
    endDate: crossesMidnight ? addDaysISO(slot.dateISO, 1) : slot.dateISO,
    endTime: formatTimeHHmm(endTotal % MINUTES_PER_DAY),
    location: "",
    note: "",
    color: null,
    tag: "",
    rrule: "",
    checkupId: null,
  };
}

/** Form values for editing/duplicating an existing event (the whole series — anchored at its first occurrence). */
export function eventToFormValues(event: OwnEvent): EventFormValues {
  const common = {
    title: event.title,
    location: event.location ?? "",
    note: event.note ?? "",
    color: event.color && isEventColorKey(event.color) ? event.color : null,
    tag: event.tag ?? "",
    rrule: event.rrule ?? "",
    checkupId: event.checkupId,
  };
  if (event.allDay) {
    return {
      ...common,
      allDay: true,
      startDate: event.startDate!,
      // DB end is exclusive, the form shows the inclusive last day.
      endDate: addDaysISO(event.endDate!, -1),
      startTime: formatTimeHHmm(DEFAULT_START_MINUTES),
      endTime: formatTimeHHmm(DEFAULT_START_MINUTES + DEFAULT_DURATION_MINUTES),
    };
  }
  const start = instantToWall(event.startAt!);
  const end = instantToWall(event.endAt!);
  return {
    ...common,
    allDay: false,
    startDate: start.dateISO,
    startTime: formatTimeHHmm(start.minutes),
    endDate: end.dateISO,
    endTime: formatTimeHHmm(end.minutes),
  };
}

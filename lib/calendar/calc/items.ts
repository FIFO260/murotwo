import { HEALTH_LAYER_COLOR, TASK_LAYER_COLOR, resolveOwnEventColor } from "@/lib/calendar/colors";
import type { EventOccurrence } from "@/lib/calendar/calc/recurrence";
import type { TimedSpan } from "@/lib/calendar/calc/segments";
import { wallTimeToInstant } from "@/lib/calendar/time";
import { addDaysISO } from "@/lib/dates";
import { describeRruleSk } from "@/lib/tasks/calc/recurrence";

export const OWN_SOURCE_ID = "own";
export const TASKS_SOURCE_ID = "tasks";
export const HEALTH_SOURCE_ID = "health";
/** `hiddenTags` entry standing for own events without a tag. */
export const UNTAGGED = "";

/**
 * One thing drawn in the calendar, whatever it came from. `id` is unique
 * across kinds (prefixed) and per occurrence, so it's a safe React key and
 * layout id; the kind-specific ids below point back to the source row.
 */
export type CalendarItem = TimedSpan & {
  kind: "own" | "external" | "task";
  /** CSS colour for the identification stripe. */
  color: string;
  /** Layer the item belongs to: "own", "health", "tasks" or a `calendar_source_calendars.id`. */
  sourceId: string;
  sourceLabel: string;
  location: string | null;
  note: string | null;
  tag: string | null;
  /** own */
  eventId: string | null;
  occurrenceDateISO: string | null;
  isRecurring: boolean;
  /** Slovak description of the series ("Každý týždeň (Pondelok, Streda), do 16. 12. 2026"). */
  recurrenceLabel: string | null;
  /** own — a check-up appointment (F8, layer "Zdravie"). */
  checkupId: string | null;
  /** task */
  taskId: string | null;
  taskDone: boolean;
  /** external */
  url: string | null;
  icalUid: string | null;
};

const BASE: Omit<CalendarItem, keyof TimedSpan | "kind" | "color" | "sourceId" | "sourceLabel"> = {
  location: null,
  note: null,
  tag: null,
  eventId: null,
  occurrenceDateISO: null,
  isRecurring: false,
  recurrenceLabel: null,
  checkupId: null,
  taskId: null,
  taskDone: false,
  url: null,
  icalUid: null,
};

export type OwnEventDetails = {
  title: string;
  color: string | null;
  tag: string | null;
  location: string | null;
  note: string | null;
  rrule: string | null;
  checkupId: string | null;
};

function safeDescribe(rrule: string): string {
  try {
    return describeRruleSk(rrule);
  } catch {
    return "Opakuje sa";
  }
}

export function fromOwnOccurrence(event: OwnEventDetails, occurrence: EventOccurrence): CalendarItem {
  return {
    ...BASE,
    id: `own:${occurrence.eventId}:${occurrence.occurrenceDateISO}`,
    title: event.title,
    allDay: occurrence.allDay,
    startAt: occurrence.startAt,
    endAt: occurrence.endAt,
    startDate: occurrence.startDate,
    endDate: occurrence.endDate,
    kind: "own",
    // A check-up appointment belongs to the "Zdravie" layer: its colour, not the event's own.
    color: event.checkupId ? HEALTH_LAYER_COLOR : resolveOwnEventColor(event.color),
    sourceId: event.checkupId ? HEALTH_SOURCE_ID : OWN_SOURCE_ID,
    sourceLabel: event.checkupId ? "Zdravie" : "Vlastné",
    checkupId: event.checkupId,
    location: event.location,
    note: event.note,
    tag: event.tag,
    eventId: occurrence.eventId,
    occurrenceDateISO: occurrence.occurrenceDateISO,
    isRecurring: event.rrule !== null,
    recurrenceLabel: event.rrule ? safeDescribe(event.rrule) : null,
  };
}

export type TaskForCalendar = {
  id: string;
  title: string;
  due_date: string | null;
  /** Postgres `time` — "HH:mm:ss". */
  due_time: string | null;
  status: string;
  parent_id: string | null;
};

/** A task marker is drawn as a short 30-minute block at its due time. */
export const TASK_MARKER_MINUTES = 30;

/**
 * Top-level tasks with a due date become calendar items: with a due time a
 * 30-minute marker, without one an all-day item. Subtasks never show up on
 * their own (same rule as every task view).
 */
export function fromTask(task: TaskForCalendar): CalendarItem | null {
  if (task.parent_id !== null || task.due_date === null) return null;

  const timing: Pick<CalendarItem, "allDay" | "startAt" | "endAt" | "startDate" | "endDate"> = task.due_time
    ? (() => {
        const startAt = wallTimeToInstant(task.due_date, task.due_time.slice(0, 5));
        return {
          allDay: false,
          startAt,
          endAt: new Date(Date.parse(startAt) + TASK_MARKER_MINUTES * 60_000).toISOString(),
          startDate: null,
          endDate: null,
        };
      })()
    : { allDay: true, startAt: null, endAt: null, startDate: task.due_date, endDate: addDaysISO(task.due_date, 1) };

  return {
    ...BASE,
    ...timing,
    id: `task:${task.id}`,
    title: task.title,
    kind: "task",
    color: TASK_LAYER_COLOR,
    sourceId: TASKS_SOURCE_ID,
    sourceLabel: "Úlohy",
    taskId: task.id,
    taskDone: task.status === "done",
  };
}

export type ExternalEventForCalendar = {
  id: string;
  title: string;
  location: string | null;
  url: string | null;
  ical_uid: string | null;
  all_day: boolean;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
};

export function fromExternal(
  event: ExternalEventForCalendar,
  calendar: { id: string; name: string; color: string },
): CalendarItem {
  return {
    ...BASE,
    id: `ext:${event.id}`,
    title: event.title,
    allDay: event.all_day,
    startAt: event.start_at,
    endAt: event.end_at,
    startDate: event.start_date,
    endDate: event.end_date,
    kind: "external",
    color: calendar.color,
    sourceId: calendar.id,
    sourceLabel: calendar.name,
    location: event.location,
    url: event.url,
    icalUid: event.ical_uid,
  };
}

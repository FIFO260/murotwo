import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import { buildCalendarItems, ownEventTags, type ExternalCalendarRef, type OwnEvent } from "@/lib/calendar/calc/build";
import type { ExternalEventForCalendar, TaskForCalendar } from "@/lib/calendar/calc/items";
import type { CalendarLayers } from "@/lib/calendar/calc/merge";
import type { DayRange } from "@/lib/calendar/calc/view-range";
import { rowToOwnEvent } from "@/lib/calendar/events/mappers";
import { getExternalCalendarLayers } from "@/lib/calendar/sources/queries";
import { parseCalendarPrefs } from "@/lib/calendar/prefs/schema";
import { coveredDays } from "@/lib/calendar/calc/segments";
import { upcomingItems } from "@/lib/calendar/calc/upcoming";
import { formatWhen } from "@/lib/calendar/format";
import { calendarItemHref } from "@/lib/calendar/view";
import { wallTimeToInstant } from "@/lib/calendar/time";
import { addDaysISO, todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { UpcomingEvent } from "@/types/overview";

/** Everything the calendar needs for a data window — raw records; the views expand/merge them. */
export type CalendarData = {
  window: DayRange;
  ownEvents: OwnEvent[];
  external: { event: ExternalEventForCalendar; calendar: ExternalCalendarRef }[];
  calendars: (ExternalCalendarRef & { enabled: boolean })[];
  /** Any external source connected (even switched off) — shows the sync button. */
  hasSources: boolean;
  tasks: TaskForCalendar[];
  layers: CalendarLayers;
};

/**
 * Own events overlapping the window (non-recurring by range, every
 * recurring one — few rows, expanded in code), cached external events of
 * switched-on calendars of enabled sources, top-level tasks due inside it,
 * and the layer prefs.
 */
export async function getCalendarData(window: DayRange): Promise<CalendarData> {
  const supabase = await createClient();
  const windowStartAt = wallTimeToInstant(window.startISO, 0);
  const windowEndAt = wallTimeToInstant(window.endISO, 0);

  const [timed, allDay, recurring, tasks, settings, externalLayers] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .is("rrule", null)
      .eq("all_day", false)
      .lt("start_at", windowEndAt)
      .gt("end_at", windowStartAt),
    supabase
      .from("events")
      .select("*")
      .is("rrule", null)
      .eq("all_day", true)
      .lt("start_date", window.endISO)
      .gt("end_date", window.startISO),
    supabase.from("events").select("*").not("rrule", "is", null),
    supabase
      .from("tasks")
      .select("id, title, due_date, due_time, status, parent_id")
      .is("parent_id", null)
      .gte("due_date", window.startISO)
      .lt("due_date", window.endISO),
    supabase.from("user_settings").select("calendar_prefs").maybeSingle(),
    getExternalCalendarLayers(supabase),
  ]);

  for (const result of [timed, allDay, recurring, tasks]) {
    if (result.error) throw result.error;
  }

  const shown = externalLayers.calendars.filter((calendar) => calendar.enabled);
  const external = await getExternalEvents(supabase, shown, window, windowStartAt, windowEndAt);

  return {
    window,
    ownEvents: [...timed.data!, ...allDay.data!, ...recurring.data!].map(rowToOwnEvent),
    external,
    calendars: externalLayers.calendars,
    hasSources: externalLayers.hasSources,
    tasks: tasks.data!,
    layers: parseCalendarPrefs(settings.data?.calendar_prefs),
  };
}

const EXTERNAL_COLUMNS =
  "id, source_calendar_id, title, location, url, ical_uid, all_day, start_at, end_at, start_date, end_date";

/** Cached events of the given calendars overlapping the window; no query at all without calendars. */
async function getExternalEvents(
  supabase: Awaited<ReturnType<typeof createClient>>,
  calendars: ExternalCalendarRef[],
  window: DayRange,
  windowStartAt: string,
  windowEndAt: string,
): Promise<CalendarData["external"]> {
  if (calendars.length === 0) return [];
  const ids = calendars.map((calendar) => calendar.id);
  const [timed, allDay] = await Promise.all([
    supabase
      .from("external_events")
      .select(EXTERNAL_COLUMNS)
      .in("source_calendar_id", ids)
      .eq("all_day", false)
      .lt("start_at", windowEndAt)
      // >= keeps zero-length events (reminders) that sit exactly on the window start.
      .gte("end_at", windowStartAt),
    supabase
      .from("external_events")
      .select(EXTERNAL_COLUMNS)
      .in("source_calendar_id", ids)
      .eq("all_day", true)
      .lt("start_date", window.endISO)
      .gt("end_date", window.startISO),
  ]);
  if (timed.error) throw timed.error;
  if (allDay.error) throw allDay.error;

  const byId = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  return [...timed.data, ...allDay.data].map(({ source_calendar_id, ...event }) => ({
    event,
    calendar: byId.get(source_calendar_id)!,
  }));
}

/** For /kalendar/zdroje: every own-event tag (any date) and the layer prefs. */
export async function getCalendarSettings(): Promise<{ tags: string[]; layers: CalendarLayers }> {
  const supabase = await createClient();
  const [events, settings] = await Promise.all([
    supabase.from("events").select("tag").not("tag", "is", null),
    supabase.from("user_settings").select("calendar_prefs").maybeSingle(),
  ]);
  if (events.error) throw events.error;
  return {
    tags: ownEventTags(events.data.map((row) => ({ tag: row.tag }))),
    layers: parseCalendarPrefs(settings.data?.calendar_prefs),
  };
}

/**
 * Overview data for the upcoming-events card: events (never tasks) from today
 * on, with the layer switches applied — hidden tags/calendars stay hidden here
 * too. (The clock card's "today" list went with the card, F7 block A.)
 */
export const getOverviewEvents = cache(async (): Promise<{ upcoming: UpcomingEvent[] }> => {
  // "now" before the first Supabase call — connection() first (Cache Components rule).
  await connection();
  const nowISO = new Date().toISOString();
  const todayISO = toLocalISODate(todayInTimeZone());
  const window = { startISO: todayISO, endISO: addDaysISO(todayISO, OVERVIEW_DAYS + 1) };

  const data = await getCalendarData(window);
  const items = buildCalendarItems(data, window, data.layers);

  return {
    upcoming: upcomingItems(items, nowISO, { days: OVERVIEW_DAYS, limit: 5 }).map((item) => ({
      id: item.id,
      label: item.title,
      when: formatWhen(item, nowISO),
      color: item.color,
      sourceLabel: item.sourceLabel,
      isCheckup: item.checkupId !== null,
      // An event already running (multi-day) opens on today, not its first day.
      href: calendarItemHref(item.id, maxISO(coveredDays(item)[0], todayISO)),
    })),
  };
});

const OVERVIEW_DAYS = 7;

const maxISO = (a: string, b: string) => (a > b ? a : b);

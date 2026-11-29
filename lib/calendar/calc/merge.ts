import { UNTAGGED, type CalendarItem } from "@/lib/calendar/calc/items";
import { instantToWall } from "@/lib/calendar/time";

/** Mirrors `user_settings.calendar_prefs`. */
export type CalendarLayers = {
  tasksLayer: boolean;
  /** Check-up appointments (F8, "Zdravie"). A tag switch still applies to them too. */
  healthLayer: boolean;
  /** Own-event tags hidden from the calendar; `UNTAGGED` ("") = events without a tag. */
  hiddenTags: string[];
  /** Off by default — exact `ical_uid` matching always runs, the title heuristic only when on. */
  heuristicDedupe: boolean;
};

export const DEFAULT_CALENDAR_LAYERS: CalendarLayers = {
  tasksLayer: true,
  healthLayer: true,
  hiddenTags: [],
  heuristicDedupe: false,
};

/** Start key comparable across all-day and timed items. */
function startKey(item: CalendarItem): string {
  return item.allDay ? item.startDate! : item.startAt!;
}

function endKey(item: CalendarItem): string {
  return item.allDay ? item.endDate! : item.endAt!;
}

function normalizeTitle(title: string): string {
  return title.trim().toLocaleLowerCase("sk").replace(/\s+/g, " ");
}

/**
 * Stable display order: within a day all-day items first, then by start
 * time, then title (Slovak collation), then id. All-day items sort by their
 * date; timed ones by their local date then minutes.
 */
export function compareItems(a: CalendarItem, b: CalendarItem): number {
  const dayA = a.allDay ? a.startDate! : instantToWall(a.startAt!).dateISO;
  const dayB = b.allDay ? b.startDate! : instantToWall(b.startAt!).dateISO;
  if (dayA !== dayB) return dayA < dayB ? -1 : 1;
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  if (!a.allDay && a.startAt !== b.startAt) return a.startAt! < b.startAt! ? -1 : 1;
  return a.title.localeCompare(b.title, "sk") || a.id.localeCompare(b.id);
}

/**
 * Drops duplicates, keeping the first occurrence in input order (own events
 * come first, then external calendars in their configured order):
 * - exact: same `ical_uid` + same start — the same invitation seen through
 *   two calendars (two Google calendars, or Google and iCloud);
 * - heuristic (opt-in): same normalized title + start + end, but only when
 *   the two items come from *different* layers — two identical entries in
 *   one calendar are taken as intentional.
 */
export function dedupeItems(items: CalendarItem[], heuristic: boolean): CalendarItem[] {
  const seenUid = new Set<string>();
  const seenHeuristic = new Map<string, string>();
  const result: CalendarItem[] = [];

  for (const item of items) {
    if (item.icalUid) {
      const key = `${item.icalUid}|${startKey(item)}`;
      if (seenUid.has(key)) continue;
      seenUid.add(key);
    }
    if (heuristic && item.kind !== "task") {
      const key = `${normalizeTitle(item.title)}|${startKey(item)}|${endKey(item)}`;
      const firstSource = seenHeuristic.get(key);
      if (firstSource !== undefined && firstSource !== item.sourceId) continue;
      if (firstSource === undefined) seenHeuristic.set(key, item.sourceId);
    }
    result.push(item);
  }
  return result;
}

/** Applies the layer switches, de-duplicates and sorts. External calendars are already filtered by `enabled`. */
export function mergeCalendarItems(
  sources: { own: CalendarItem[]; external: CalendarItem[]; tasks: CalendarItem[] },
  layers: CalendarLayers,
): CalendarItem[] {
  const hiddenTags = new Set(layers.hiddenTags);
  const own = sources.own.filter(
    (item) => !hiddenTags.has(item.tag ?? UNTAGGED) && (layers.healthLayer || item.checkupId === null),
  );
  const tasks = layers.tasksLayer ? sources.tasks : [];
  return dedupeItems([...own, ...sources.external, ...tasks], layers.heuristicDedupe).sort(compareItems);
}

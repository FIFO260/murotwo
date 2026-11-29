import type { CalendarItem } from "@/lib/calendar/calc/items";
import { compareItems } from "@/lib/calendar/calc/merge";
import { instantToWall } from "@/lib/calendar/time";
import { addDaysISO } from "@/lib/dates";

/**
 * Events (not tasks — they have their own Overview card) still relevant
 * from `nowISO` on: timed ones that haven't ended, all-day ones from today,
 * within the next `days` days. Ongoing items come first because they sort
 * by start.
 */
export function upcomingItems(
  items: CalendarItem[],
  nowISO: string,
  options: { days: number; limit: number },
): CalendarItem[] {
  const todayISO = instantToWall(nowISO).dateISO;
  const horizonDayISO = addDaysISO(todayISO, options.days);
  return items
    .filter((item) => item.kind !== "task")
    .filter((item) =>
      item.allDay
        ? item.endDate! > todayISO && item.startDate! < horizonDayISO
        : item.endAt! > nowISO && instantToWall(item.startAt!).dateISO < horizonDayISO,
    )
    .sort(compareItems)
    .slice(0, options.limit);
}

export type CalendarView = "mesiac" | "tyzden" | "den" | "agenda";

export const CALENDAR_VIEW_COOKIE = "calendar-view";
export const CALENDAR_VIEWS: CalendarView[] = ["mesiac", "tyzden", "den", "agenda"];

export const CALENDAR_VIEW_LABELS: Record<CalendarView, string> = {
  mesiac: "Mesiac",
  tyzden: "Týždeň",
  den: "Deň",
  agenda: "Agenda",
};

/**
 * F8: the check-ups list lives in the calendar as one more `?pohlad=` value — not a date view (no period, no
 * navigation), so it isn't in CALENDAR_VIEWS and is never remembered as the default view.
 */
export const CHECKUPS_VIEW = "prehliadky";
export const CHECKUPS_LABEL = "Prehliadky";
export const CHECKUPS_HREF = `/kalendar?pohlad=${CHECKUPS_VIEW}`;

export function isCalendarView(value: string | undefined): value is CalendarView {
  return value !== undefined && (CALENDAR_VIEWS as string[]).includes(value);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in "YYYY-MM-DD" (rejects 2026-02-30 and friends). */
export function isValidISODate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * `/kalendar?pohlad=tyzden&datum=2026-11-17` → view + anchor, falling back
 * to the remembered view (cookie) / default and to today for anything
 * missing or malformed. `explicitView` tells the phone not to switch to
 * agenda when a view was asked for.
 */
export function parseCalendarParams(
  params: { pohlad?: string | null; datum?: string | null },
  fallback: { view: CalendarView; todayISO: string },
): { view: CalendarView; anchorISO: string; explicitView: boolean } {
  const explicitView = isCalendarView(params.pohlad ?? undefined);
  return {
    view: explicitView ? (params.pohlad as CalendarView) : fallback.view,
    anchorISO: isValidISODate(params.datum) ? params.datum : fallback.todayISO,
    explicitView,
  };
}

export function calendarHref(view: CalendarView, anchorISO: string): string {
  return `/kalendar?pohlad=${view}&datum=${anchorISO}`;
}

/** Search param naming the item to open on arrival (Overview "Nadchádzajúce" rows — A17). */
export const CALENDAR_ITEM_PARAM = "udalost";

/** The item's day in the day view, with the item's popover opened on arrival. */
export function calendarItemHref(itemId: string, dayISO: string): string {
  return `${calendarHref("den", dayISO)}&${CALENDAR_ITEM_PARAM}=${encodeURIComponent(itemId)}`;
}

import type { CalendarItem } from "@/lib/calendar/calc/items";
import { instantToWall } from "@/lib/calendar/time";
import { daysBetweenISO, parseIsoDateLocal } from "@/lib/dates";

const WEEKDAY_SHORT = ["po", "ut", "st", "št", "pi", "so", "ne"];

/** "8:00" — Slovak style, no leading zero on the hour. */
export function formatClock(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function weekdayShort(dateISO: string): string {
  return WEEKDAY_SHORT[(parseIsoDateLocal(dateISO).getDay() + 6) % 7];
}

function shortDate(dateISO: string): string {
  const [, month, day] = dateISO.split("-").map(Number);
  return `${day}. ${month}.`;
}

/** "8:00–9:30" for timed items, "celý deň" for all-day. */
export function formatTimeRange(item: Pick<CalendarItem, "allDay" | "startAt" | "endAt">): string {
  if (item.allDay) return "celý deň";
  return `${formatClock(instantToWall(item.startAt!).minutes)}–${formatClock(instantToWall(item.endAt!).minutes)}`;
}

function dayLabel(dateISO: string, todayISO: string): string {
  const diff = daysBetweenISO(todayISO, dateISO);
  if (diff === 0) return "dnes";
  if (diff === 1) return "zajtra";
  if (diff > 1 && diff < 7) return weekdayShort(dateISO);
  return shortDate(dateISO);
}

/**
 * Relative "when" label for the Overview list: "prebieha", "o 25 min",
 * "dnes 14:00", "zajtra 8:00", "st 8:00", "19. 12. 8:00"; all-day items
 * "dnes" / "zajtra" / "st" / "19. 12." (an all-day item that started
 * earlier and still runs reads "dnes").
 */
export function formatWhen(item: Pick<CalendarItem, "allDay" | "startAt" | "endAt" | "startDate">, nowISO: string): string {
  const todayISO = instantToWall(nowISO).dateISO;
  if (item.allDay) return item.startDate! <= todayISO ? "dnes" : dayLabel(item.startDate!, todayISO);

  if (item.startAt! <= nowISO) return "prebieha";
  const minutesUntil = Math.round((Date.parse(item.startAt!) - Date.parse(nowISO)) / 60_000);
  if (minutesUntil < 60) return `o ${Math.max(1, minutesUntil)} min`;
  const start = instantToWall(item.startAt!);
  return `${dayLabel(start.dateISO, todayISO)} ${formatClock(start.minutes)}`;
}

/**
 * Age of a source's last sync for /kalendar/zdroje: "práve teraz",
 * "pred 5 min", "pred 3 h", "včera 14:05", "16. 11. 14:05"; null = never.
 */
export function formatSyncedAgo(lastSyncedAt: string | null, nowISO: string): string {
  if (!lastSyncedAt) return "ešte nesynchronizované";
  const minutes = Math.floor((Date.parse(nowISO) - Date.parse(lastSyncedAt)) / 60_000);
  if (minutes < 1) return "práve teraz";
  if (minutes < 60) return `pred ${minutes} min`;
  const synced = instantToWall(lastSyncedAt);
  const todayISO = instantToWall(nowISO).dateISO;
  if (synced.dateISO === todayISO) return `pred ${Math.floor(minutes / 60)} h`;
  const day = daysBetweenISO(synced.dateISO, todayISO) === 1 ? "včera" : shortDate(synced.dateISO);
  return `${day} ${formatClock(synced.minutes)}`;
}

const MONTH_GENITIVE = [
  "januára", "februára", "marca", "apríla", "mája", "júna",
  "júla", "augusta", "septembra", "októbra", "novembra", "decembra",
];
const MONTH_NOMINATIVE = [
  "Január", "Február", "Marec", "Apríl", "Máj", "Jún",
  "Júl", "August", "September", "Október", "November", "December",
];
const WEEKDAY_LONG = ["Pondelok", "Utorok", "Streda", "Štvrtok", "Piatok", "Sobota", "Nedeľa"];
export const WEEKDAY_HEADERS = ["Po", "Ut", "St", "Št", "Pi", "So", "Ne"];

function parts(dateISO: string): { year: number; month: number; day: number; weekday: number } {
  const [year, month, day] = dateISO.split("-").map(Number);
  return { year, month, day, weekday: (parseIsoDateLocal(dateISO).getDay() + 6) % 7 };
}

/** "Utorok 17. novembra" — day headings in agenda and the day view title. */
export function formatLongDay(dateISO: string): string {
  const { month, day, weekday } = parts(dateISO);
  return `${WEEKDAY_LONG[weekday]} ${day}. ${MONTH_GENITIVE[month - 1]}`;
}

/** Toolbar title for the visible period. `lastDayISO` is inclusive. */
export function formatPeriodTitle(
  view: "mesiac" | "tyzden" | "den" | "agenda",
  anchorISO: string,
  firstDayISO: string,
  lastDayISO: string,
): string {
  const anchor = parts(anchorISO);
  if (view === "mesiac") return `${MONTH_NOMINATIVE[anchor.month - 1]} ${anchor.year}`;
  if (view === "den") return `${formatLongDay(anchorISO)} ${anchor.year}`;
  const first = parts(firstDayISO);
  const last = parts(lastDayISO);
  if (first.year !== last.year) return `${first.day}. ${first.month}. ${first.year} – ${last.day}. ${last.month}. ${last.year}`;
  if (first.month !== last.month) return `${first.day}. ${first.month}. – ${last.day}. ${last.month}. ${last.year}`;
  return `${first.day}.–${last.day}. ${MONTH_GENITIVE[first.month - 1]} ${first.year}`;
}

/** Full spoken/tooltip label: "Matematika 2, utorok 17. novembra 8:00–9:30, A-215, Vlastné". */
export function formatItemLabel(
  item: Pick<CalendarItem, "title" | "allDay" | "startAt" | "endAt" | "startDate" | "location" | "sourceLabel" | "kind" | "taskDone">,
): string {
  const dayISO = item.allDay ? item.startDate! : instantToWall(item.startAt!).dateISO;
  const parts = [
    item.kind === "task" ? `Úloha${item.taskDone ? " (hotová)" : ""}: ${item.title}` : item.title,
    `${formatLongDay(dayISO).toLocaleLowerCase("sk")} ${formatTimeRange(item)}`,
    item.location,
    item.sourceLabel,
  ];
  return parts.filter(Boolean).join(", ");
}

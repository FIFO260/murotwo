import { addDays, addMonths, differenceInCalendarDays, startOfMonth, subDays, subMonths } from "date-fns";

export const DEFAULT_TIME_ZONE = "Europe/Bratislava";

/**
 * Never use `Date.prototype.toISOString()` for a local calendar date — it
 * converts to UTC first, which shifts the day near midnight in CET/CEST.
 * This reads the wall-clock y/m/d straight off the Date instead.
 */
export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Resolves an arbitrary instant into the project's timezone, returning a
 * local wall-clock Date — the same Intl-based technique `todayInTimeZone`
 * uses for "now", generalized to any instant. Needed for DB `timestamptz`
 * values (e.g. `habits.created_at`) — a naive `date.toISOString().slice(0,
 * 10)` shifts the day near midnight in CET/CEST, the exact mistake this
 * whole file exists to avoid.
 */
export function dateInTimeZone(date: Date, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  return new Date(year, month - 1, day);
}

/**
 * "Today" per the project's single timezone, never the server's own clock
 * (Vercel runs in UTC) — resolved via Intl so it's correct regardless of
 * the host's local TZ setting, not by assuming `process.env.TZ`.
 */
export function todayInTimeZone(timeZone: string = DEFAULT_TIME_ZONE): Date {
  return dateInTimeZone(new Date(), timeZone);
}

/** The project-timezone calendar date (ISO) of an arbitrary instant, e.g. a `timestamptz` column. */
export function toLocalISODateFromInstant(isoInstant: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  return toLocalISODate(dateInTimeZone(new Date(isoInstant), timeZone));
}

/** First-of-month ISO date for the month containing `date` — the `budgets.month` convention. */
export function startOfMonthISO(date: Date): string {
  return toLocalISODate(startOfMonth(date));
}

/** Previous month's first-of-month ISO date, given a first-of-month ISO date. */
export function previousMonthISO(monthISO: string): string {
  const [year, month] = monthISO.split("-").map(Number);
  return toLocalISODate(startOfMonth(subMonths(new Date(year, month - 1, 1), 1)));
}

/** Next month's first-of-month ISO date, given a first-of-month ISO date. */
export function nextMonthISO(monthISO: string): string {
  const [year, month] = monthISO.split("-").map(Number);
  return toLocalISODate(startOfMonth(addMonths(new Date(year, month - 1, 1), 1)));
}

/** Parses a plain "YYYY-MM-DD" date as local wall-clock midnight, never UTC. */
export function parseIsoDateLocal(dateISO: string): Date {
  const [year, month, day] = dateISO.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** `count` calendar days ending at `referenceDate`, oldest first (e.g. count=8 → today and the 7 before it). */
export function lastNDaysISO(count: number, referenceDate: Date): string[] {
  return Array.from({ length: count }, (_, index) => toLocalISODate(subDays(referenceDate, count - 1 - index)));
}

/** Positive when `toISO` is after `fromISO`, negative when before — both plain "YYYY-MM-DD" dates. */
export function daysBetweenISO(fromISO: string, toISO: string): number {
  return differenceInCalendarDays(parseIsoDateLocal(toISO), parseIsoDateLocal(fromISO));
}

/** `count` first-of-month ISO dates ending at `referenceMonthISO`, oldest first. */
export function lastNMonthsISO(count: number, referenceMonthISO: string): string[] {
  const months = [referenceMonthISO];
  let current = referenceMonthISO;
  for (let i = 1; i < count; i++) {
    current = previousMonthISO(current);
    months.unshift(current);
  }
  return months;
}

/** `dateISO` shifted by `days` calendar days (negative goes back) — pure calendar math, DST-proof. */
export function addDaysISO(dateISO: string, days: number): string {
  return toLocalISODate(addDays(parseIsoDateLocal(dateISO), days));
}

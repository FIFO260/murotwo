import { TZDate, tzOffset } from "@date-fns/tz";

import { DEFAULT_TIME_ZONE } from "@/lib/dates";

/**
 * The calendar always renders in the project's single timezone, never the
 * browser's or the server's (Vercel runs in UTC). Timed events are stored
 * as instants (`timestamptz`) and converted to/from Europe/Bratislava
 * wall-clock time only here, via TZDate — never by adding a fixed offset,
 * which would be wrong for half of every year.
 */
export const CALENDAR_TIME_ZONE = DEFAULT_TIME_ZONE;

export const MINUTES_PER_DAY = 24 * 60;

export type WallTime = {
  /** Local calendar date, "YYYY-MM-DD". */
  dateISO: string;
  /** Minutes since local midnight, 0–1439. */
  minutes: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** "HH:mm" → minutes since midnight. Throws on malformed input — callers validate with Zod first. */
export function parseTimeHHmm(time: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) throw new Error(`Invalid time "${time}"`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid time "${time}"`);
  return hours * 60 + minutes;
}

/** Minutes since midnight → "HH:mm". */
export function formatTimeHHmm(minutes: number): string {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/**
 * Local wall-clock date + time → UTC instant (ISO string, for `timestamptz`).
 *
 * Resolved by hand from `tzOffset` rather than `new TZDate(y, m, d, h, mi)`:
 * TZDate's choice for an ambiguous fall-back time depends on the *host's*
 * own timezone (verified: a Europe-based machine and a UTC/US one disagree),
 * which is exactly the server-vs-browser drift this file exists to rule out.
 *
 * DST edges, deterministic everywhere:
 * - nonexistent spring-forward time (29. 3. 2026 02:30) → moved forward by
 *   the gap (03:30 CEST); `isNonexistentLocalTime` lets the form warn;
 * - ambiguous fall-back time (25. 10. 2026 02:30) → the first occurrence
 *   (CEST), the same choice Google Calendar makes.
 */
export function wallTimeToInstant(dateISO: string, time: string | number): string {
  const minutes = typeof time === "number" ? time : parseTimeHHmm(time);
  const [year, month, day] = dateISO.split("-").map(Number);
  return new Date(
    zonedWallTimeToMs({ year, month, day, hour: Math.floor(minutes / 60), minute: minutes % 60 }, CALENDAR_TIME_ZONE),
  ).toISOString();
}

export type WallDateTime = { year: number; month: number; day: number; hour: number; minute: number; second?: number };

/**
 * Wall-clock time in any IANA zone → epoch ms, with the same DST rules as
 * `wallTimeToInstant` (gap → moved forward, ambiguous → first occurrence).
 * Used for imported iCalendar times (TZID=America/New_York etc.).
 */
export function zonedWallTimeToMs(wall: WallDateTime, timeZone: string): number {
  // The wall time read as if it were UTC; the real instant is this minus the zone offset.
  const naiveUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second ?? 0);
  const HALF_DAY = 12 * 60 * 60 * 1000;
  // Offsets in force half a day either side — they differ only across a transition.
  const offsetBefore = tzOffset(timeZone, new Date(naiveUtc - HALF_DAY));
  const offsetAfter = tzOffset(timeZone, new Date(naiveUtc + HALF_DAY));

  const candidates = [offsetBefore, offsetAfter]
    .map((offset) => naiveUtc - offset * 60_000)
    .filter((instant) => tzOffset(timeZone, new Date(instant)) * 60_000 + instant === naiveUtc)
    .sort((a, b) => a - b);

  // No candidate = the spring-forward gap; the pre-gap offset lands one gap later.
  return candidates[0] ?? naiveUtc - offsetBefore * 60_000;
}

/** True for a time zone name the runtime knows (IANA, e.g. "Europe/Bratislava"). */
export function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** UTC instant → local wall-clock date and minutes since midnight. */
export function instantToWall(isoInstant: string): WallTime {
  const zoned = new TZDate(Date.parse(isoInstant), CALENDAR_TIME_ZONE);
  return {
    dateISO: `${zoned.getFullYear()}-${pad2(zoned.getMonth() + 1)}-${pad2(zoned.getDate())}`,
    minutes: zoned.getHours() * 60 + zoned.getMinutes(),
  };
}

/** True when the wall-clock time doesn't exist that day (the spring-forward gap). */
export function isNonexistentLocalTime(dateISO: string, time: string | number): boolean {
  const minutes = typeof time === "number" ? time : parseTimeHHmm(time);
  const back = instantToWall(wallTimeToInstant(dateISO, minutes));
  return back.dateISO !== dateISO || back.minutes !== minutes;
}

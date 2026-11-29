import { rrulestr } from "rrule";

function parseIsoDateUtc(dateISO: string): Date {
  const [year, month, day] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatUtcDateIso(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Shared by recurring payments and recurring tasks — both are calendar-day
 * events ("due the 1st"), not time-of-day events. Every date here is
 * anchored at UTC midnight and read back via UTC getters, treating the RRULE
 * as pure calendar-date matching — this sidesteps rrule's tzid machinery
 * entirely. Passing a
 * locally-constructed `Date` (e.g. `new Date(y, m, d)`) instead would
 * shift the instant by the local UTC offset, which rrule then reads back
 * as the *previous* UTC calendar day in any timezone east of UTC — the
 * BYMONTHDAY/BYDAY match would silently land on the wrong day.
 */
function buildRule(rrule: string, dtstartISO: string) {
  return rrulestr(rrule, { dtstart: parseIsoDateUtc(dtstartISO) });
}

/** The next occurrence strictly after `afterDateISO`, anchored at that same date. */
export function nextOccurrenceAfter(rrule: string, afterDateISO: string): string | null {
  const rule = buildRule(rrule, afterDateISO);
  const next = rule.after(parseIsoDateUtc(afterDateISO), false);
  return next ? formatUtcDateIso(next) : null;
}

/** All occurrences in [startISO, endISO], inclusive on both ends, anchored at startISO. */
export function occurrencesBetween(rrule: string, startISO: string, endISO: string): string[] {
  const rule = buildRule(rrule, startISO);
  return rule.between(parseIsoDateUtc(startISO), parseIsoDateUtc(endISO), true).map(formatUtcDateIso);
}

/**
 * Occurrence dates of a rule anchored at the *series start* (`dtstartISO`),
 * within the half-open day range [fromISO, toISOExclusive). Unlike
 * `occurrencesBetween` — which anchors at the window start, fine for tasks
 * and payments that re-anchor on every occurrence — calendar events keep one
 * fixed anchor, so COUNT and INTERVAL must be counted from the first
 * occurrence, not from whatever week happens to be on screen.
 */
export function occurrenceDatesInRange(
  rrule: string,
  dtstartISO: string,
  fromISO: string,
  toISOExclusive: string,
): string[] {
  if (toISOExclusive <= fromISO) return [];
  const rule = buildRule(rrule, dtstartISO);
  const end = parseIsoDateUtc(toISOExclusive);
  return rule
    .between(parseIsoDateUtc(fromISO), new Date(end.getTime() - 1), true)
    .map(formatUtcDateIso);
}

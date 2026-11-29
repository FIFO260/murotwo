import ICAL from "ical.js";

import type { DayRange } from "@/lib/calendar/calc/view-range";
import { ProviderError, type NormalizedExternalEvent } from "@/lib/calendar/providers/types";
import { CALENDAR_TIME_ZONE, isKnownTimeZone, wallTimeToInstant, zonedWallTimeToMs } from "@/lib/calendar/time";
import { addDaysISO } from "@/lib/dates";

/**
 * iCalendar text (an .ics feed or CalDAV objects) → events overlapping the
 * window, recurring series expanded into occurrences (plan F5 §5).
 *
 * Time zones are resolved here, not by ical.js: an IANA TZID (what iCloud
 * and Google send) goes through the same DST rules as the rest of the app;
 * a non-IANA TZID (Outlook's "Central Europe Standard Time") uses the file's
 * own VTIMEZONE; floating times and unknown zones are read as
 * Europe/Bratislava. Overrides (RECURRENCE-ID) are matched to occurrences by
 * instant, so a UTC recurrence id still finds a TZID series.
 */

/**
 * Guard against FREQ=SECONDLY-style series starting decades ago. ical.js
 * can't fast-forward (starting later would re-anchor COUNT/INTERVAL), so
 * occurrences before the window are walked, but cheaply (see below).
 */
const MAX_ITERATIONS = 200_000;

type Vevent = InstanceType<typeof ICAL.Component>;
type IcalTime = InstanceType<typeof ICAL.Time>;

/** "/citadel.org/20250101_1/Europe/Bratislava" style prefixes → the IANA tail. */
function ianaZone(tzid: string | null): string | null {
  if (!tzid) return null;
  if (isKnownTimeZone(tzid)) return tzid;
  const tail = /([A-Za-z]+\/[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)?)$/.exec(tzid)?.[1];
  return tail && isKnownTimeZone(tail) ? tail : null;
}

/** Epoch ms of a date-time; `tzid` is the TZID parameter of the property the time came from. */
function toMs(time: IcalTime, tzid: string | null): number {
  if (time.zone === ICAL.Timezone.utcTimezone || time.zone?.tzid === "UTC") return time.toUnixTime() * 1000;
  const { year, month, day, hour, minute, second } = time;
  const wall = { year, month, day, hour, minute, second };
  const zone = ianaZone(tzid ?? time.zone?.tzid ?? null);
  if (zone) return zonedWallTimeToMs(wall, zone);
  // A VTIMEZONE defined in the file (ical.js resolved it while parsing).
  if (tzid && time.zone?.component) return time.toUnixTime() * 1000;
  return zonedWallTimeToMs(wall, CALENDAR_TIME_ZONE);
}

function dateISO(time: IcalTime): string {
  return `${time.year}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
}

function tzidOf(vevent: Vevent, name: "dtstart" | "dtend" | "recurrence-id"): string | null {
  const value = vevent.getFirstProperty(name)?.getParameter("tzid");
  return typeof value === "string" ? value : null;
}

function text(vevent: Vevent, name: string): string | null {
  const value = vevent.getFirstPropertyValue(name);
  return typeof value === "string" ? value : null;
}

/** Key shared by an occurrence and the override replacing it. */
function occurrenceKey(time: IcalTime, tzid: string | null): string {
  return time.isDate ? dateISO(time) : String(toMs(time, tzid));
}

function isCancelled(vevent: Vevent): boolean {
  return text(vevent, "status")?.toUpperCase() === "CANCELLED";
}

type Span = Pick<NormalizedExternalEvent, "allDay" | "startAt" | "endAt" | "startDate" | "endDate">;

function toSpan(start: IcalTime, end: IcalTime | null, startTzid: string | null, endTzid: string | null): Span {
  if (start.isDate) {
    const startDate = dateISO(start);
    const endDate = end?.isDate ? dateISO(end) : null;
    return {
      allDay: true,
      startAt: null,
      endAt: null,
      startDate,
      endDate: endDate && endDate > startDate ? endDate : addDaysISO(startDate, 1),
    };
  }
  const startMs = toMs(start, startTzid);
  const endMs = end && !end.isDate ? toMs(end, endTzid) : startMs;
  return {
    allDay: false,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(Math.max(endMs, startMs)).toISOString(),
    startDate: null,
    endDate: null,
  };
}

/** DTEND, else DTSTART + DURATION, else null (zero-length / one day). */
function endOf(event: InstanceType<typeof ICAL.Event>): IcalTime | null {
  const vevent = event.component;
  if (vevent.hasProperty("dtend") || vevent.hasProperty("duration")) return event.endDate;
  return null;
}

function overlaps(span: Span, window: DayRange, windowStartAt: string, windowEndAt: string): boolean {
  if (span.allDay) return span.startDate! < window.endISO && span.endDate! > window.startISO;
  // >= keeps zero-length events sitting exactly on the window start.
  return span.startAt! < windowEndAt && span.endAt! >= windowStartAt;
}

/** A feed's URL property becomes a link in the UI — only http(s), never javascript:/data:. */
function webUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function details(vevent: Vevent, uid: string, externalId: string, span: Span): NormalizedExternalEvent {
  return {
    externalId,
    icalUid: uid,
    title: text(vevent, "summary") ?? "",
    location: text(vevent, "location"),
    url: webUrl(text(vevent, "url")),
    ...span,
  };
}

/**
 * Parses one iCalendar document (VCALENDAR with any number of VEVENTs) and
 * returns the events and occurrences overlapping `window`. Cancelled events
 * and occurrences, EXDATEs and events without UID or DTSTART are skipped.
 * Throws `ProviderError("invalid_response")` for text that isn't iCalendar.
 */
export function parseICalEvents(ics: string, window: DayRange): NormalizedExternalEvent[] {
  let root: Vevent;
  try {
    root = new ICAL.Component(ICAL.parse(ics));
  } catch {
    throw new ProviderError("invalid_response");
  }
  if (root.name !== "vcalendar") throw new ProviderError("invalid_response");

  const windowStartAt = wallTimeToInstant(window.startISO, 0);
  const windowEndAt = wallTimeToInstant(window.endISO, 0);
  // Recurrence ids are compared on local dates; one day of slack covers any zone offset.
  const iterateUntil = addDaysISO(window.endISO, 1);

  // Group by UID: the series master and its overrides travel together.
  const byUid = new Map<string, { master: Vevent | null; overrides: Vevent[] }>();
  for (const vevent of root.getAllSubcomponents("vevent")) {
    const uid = text(vevent, "uid");
    if (!uid || !vevent.hasProperty("dtstart")) continue;
    const group = byUid.get(uid) ?? { master: null, overrides: [] };
    if (vevent.hasProperty("recurrence-id")) group.overrides.push(vevent);
    else group.master = vevent;
    byUid.set(uid, group);
  }

  const results = new Map<string, NormalizedExternalEvent>();
  const add = (event: NormalizedExternalEvent) => results.set(event.externalId, event);

  for (const [uid, { master, overrides }] of byUid) {
    const overrideByKey = new Map<string, Vevent>();
    for (const override of overrides) {
      const recurrenceId = override.getFirstPropertyValue("recurrence-id") as IcalTime;
      overrideByKey.set(occurrenceKey(recurrenceId, tzidOf(override, "recurrence-id")), override);
    }
    const usedOverrides = new Set<string>();

    if (master && !isCancelled(master)) {
      const event = new ICAL.Event(master);
      const startTzid = tzidOf(master, "dtstart");
      const endTzid = tzidOf(master, "dtend") ?? startTzid;

      if (!event.isRecurring()) {
        const span = toSpan(event.startDate, endOf(event), startTzid, endTzid);
        if (overlaps(span, window, windowStartAt, windowEndAt)) add(details(master, uid, uid, span));
      } else {
        const hasEnd = endOf(event) !== null;
        // Occurrences starting before this date end before the window: skipped without
        // computing anything (an override of one still gets its turn in the loop below).
        const skipBefore = addDaysISO(window.startISO, -(Math.ceil(event.duration.toSeconds() / 86_400) + 1));
        const iterator = event.iterator();
        for (let i = 0, next = iterator.next(); next && i < MAX_ITERATIONS; i++, next = iterator.next()) {
          const day = dateISO(next);
          if (day > iterateUntil) break;
          if (day < skipBefore) continue;
          const key = occurrenceKey(next, startTzid);
          const externalId = `${uid}::${key}`;
          const override = overrideByKey.get(key);
          if (override) {
            usedOverrides.add(key);
            if (isCancelled(override)) continue;
            const overrideEvent = new ICAL.Event(override);
            const span = toSpan(
              overrideEvent.startDate,
              endOf(overrideEvent),
              tzidOf(override, "dtstart"),
              tzidOf(override, "dtend") ?? tzidOf(override, "dtstart"),
            );
            if (overlaps(span, window, windowStartAt, windowEndAt)) add(details(override, uid, externalId, span));
            continue;
          }
          const occurrence = event.getOccurrenceDetails(next);
          const span = toSpan(occurrence.startDate, hasEnd ? occurrence.endDate : null, startTzid, endTzid);
          if (overlaps(span, window, windowStartAt, windowEndAt)) add(details(master, uid, externalId, span));
        }
      }
    }

    // Overrides not reached by the expansion: moved into the window from an
    // occurrence outside it, or sent without their master (CalDAV invites).
    for (const [key, override] of overrideByKey) {
      if (usedOverrides.has(key) || isCancelled(override)) continue;
      const overrideEvent = new ICAL.Event(override);
      const span = toSpan(
        overrideEvent.startDate,
        endOf(overrideEvent),
        tzidOf(override, "dtstart"),
        tzidOf(override, "dtend") ?? tzidOf(override, "dtstart"),
      );
      if (overlaps(span, window, windowStartAt, windowEndAt)) add(details(override, uid, `${uid}::${key}`, span));
    }
  }

  return [...results.values()];
}

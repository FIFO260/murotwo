import "server-only";

import { createDAVClient, type DAVCalendar } from "tsdav";

import { appleOnly, davErrorToProviderError, parseAppleCredentials } from "@/lib/calendar/providers/apple-shared";
import { parseICalEvents } from "@/lib/calendar/providers/ical-parse";
import { type CalendarProvider, type NormalizedExternalEvent } from "@/lib/calendar/providers/types";
import { wallTimeToInstant } from "@/lib/calendar/time";

const ICLOUD_CALDAV_URL = "https://caldav.icloud.com";
const REQUEST_TIMEOUT_MS = 20_000;

const appleOnlyFetch = appleOnly(fetch, REQUEST_TIMEOUT_MS);

function displayName(calendar: DAVCalendar): string {
  return typeof calendar.displayName === "string" && calendar.displayName.trim()
    ? calendar.displayName.trim().slice(0, 200)
    : "iCloud kalendár";
}

/**
 * Apple iCloud over CalDAV with an app-specific password (plan F5 P2).
 * Credentials: JSON `{appleId, appPassword}` (encrypted at rest). Only
 * calendars holding events (VEVENT) are listed — reminders lists are left
 * out. All of them start switched on: they're the user's own calendars.
 */
export const appleProvider: CalendarProvider = {
  id: "apple",
  open(credentials) {
    const { appleId, appPassword } = parseAppleCredentials(credentials);
    let client: ReturnType<typeof createDAVClient> | null = null;
    const connect = () =>
      (client ??= createDAVClient({
        serverUrl: ICLOUD_CALDAV_URL,
        credentials: { username: appleId, password: appPassword },
        authMethod: "Basic",
        defaultAccountType: "caldav",
        fetch: appleOnlyFetch,
      }));
    const calendarsByUrl = new Map<string, DAVCalendar>();

    return {
      async listCalendars() {
        try {
          const calendars = await (await connect()).fetchCalendars();
          return calendars
            .filter((calendar) => !calendar.components || calendar.components.includes("VEVENT"))
            .map((calendar) => {
              calendarsByUrl.set(calendar.url, calendar);
              return {
                externalId: calendar.url,
                name: displayName(calendar),
                // iCloud sends #RRGGBBAA; the alpha is dropped.
                color: typeof calendar.calendarColor === "string" ? calendar.calendarColor.slice(0, 7) : null,
                primary: true,
              };
            });
        } catch (error) {
          throw davErrorToProviderError(error);
        }
      },

      async fetchEvents(calendar, window) {
        let objects: { data?: unknown }[];
        try {
          objects = await (await connect()).fetchCalendarObjects({
            calendar: calendarsByUrl.get(calendar.externalId) ?? { url: calendar.externalId },
            timeRange: { start: wallTimeToInstant(window.startISO, 0), end: wallTimeToInstant(window.endISO, 0) },
          });
        } catch (error) {
          throw davErrorToProviderError(error);
        }
        // One object = one series (with its overrides). A broken one is skipped, not fatal.
        const events: NormalizedExternalEvent[] = [];
        for (const object of objects) {
          if (typeof object.data !== "string") continue;
          try {
            events.push(...parseICalEvents(object.data, window));
          } catch {
            // skipped
          }
        }
        return events;
      },

      updatedCredentials: () => null,
    };
  },
};

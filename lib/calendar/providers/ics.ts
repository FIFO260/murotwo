import "server-only";

import { parseICalEvents } from "@/lib/calendar/providers/ical-parse";
import { ProviderError, type CalendarProvider, type ProviderCalendar } from "@/lib/calendar/providers/types";
import { BlockedUrlError, ResponseTooLargeError, fetchPublicText } from "@/lib/net/fetch-public";

const MAX_FEED_BYTES = 10 * 1024 * 1024;
const FEED_TIMEOUT_MS = 15_000;

/** The one calendar of a feed. */
export const ICS_CALENDAR_ID = "feed";

/** Downloads a feed; every failure becomes a `ProviderError` (never the URL or the server's text). */
export async function fetchIcsFeed(url: string): Promise<string> {
  let response: { status: number; text: string };
  try {
    response = await fetchPublicText(new URL(url), {
      maxBytes: MAX_FEED_BYTES,
      timeoutMs: FEED_TIMEOUT_MS,
      accept: "text/calendar, */*;q=0.5",
    });
  } catch (error) {
    if (error instanceof BlockedUrlError || error instanceof TypeError) throw new ProviderError("gone");
    if (error instanceof ResponseTooLargeError) throw new ProviderError("invalid_response");
    throw new ProviderError("unavailable");
  }
  const { status, text } = response;
  if ([401, 403, 404, 410].includes(status)) throw new ProviderError("gone");
  if (status === 429) throw new ProviderError("rate_limited");
  if (status < 200 || status >= 300) throw new ProviderError("unavailable");
  return text;
}

/** Unfolded value of a top-level VCALENDAR property (X-WR-CALNAME …), or null. */
function calendarProperty(ics: string, name: string): string | null {
  const unfolded = ics.replace(/\r?\n[ \t]/g, "");
  const header = unfolded.split(/\r?\nBEGIN:VEVENT/)[0];
  const match = new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, "mi").exec(header);
  const value = match?.[1].trim().replace(/\\([,;\\])/g, "$1");
  return value || null;
}

/** Feed name and colour (Apple's `X-APPLE-CALENDAR-COLOR` is #RRGGBBAA — the alpha is dropped). */
export function describeIcsFeed(ics: string, fallbackName: string): ProviderCalendar {
  const color = calendarProperty(ics, "X-APPLE-CALENDAR-COLOR")?.slice(0, 7) ?? null;
  return {
    externalId: ICS_CALENDAR_ID,
    name: (calendarProperty(ics, "X-WR-CALNAME") ?? fallbackName).slice(0, 200),
    color,
    primary: true,
  };
}

/**
 * Subscription to one `.ics` URL (the credential). The feed is downloaded
 * once per sync session and serves both the calendar list and the events.
 */
export const icsProvider: CalendarProvider = {
  id: "ics",
  open(url) {
    let feed: Promise<string> | null = null;
    const load = () => (feed ??= fetchIcsFeed(url));
    return {
      async listCalendars() {
        return [describeIcsFeed(await load(), new URL(url).hostname)];
      },
      async fetchEvents(_calendar, window) {
        return parseICalEvents(await load(), window);
      },
      updatedCredentials: () => null,
    };
  },
};

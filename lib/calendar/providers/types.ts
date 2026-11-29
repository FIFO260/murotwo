import type { DayRange } from "@/lib/calendar/calc/view-range";
import type { Json } from "@/lib/types/database";

/**
 * Contract every calendar integration implements (plan F5 §8). Providers are
 * read-only: sync is one-way (source → app). They run only on the server and
 * get the decrypted credentials of one `calendar_sources` row; nothing they
 * return may contain secrets, and their errors go through `toSyncError`
 * before anything is stored or shown.
 */

export type ProviderId = "google" | "apple" | "notion" | "ics";

/** One calendar as the provider lists it (Google calendar, CalDAV collection, Notion data source, .ics feed). */
export type ProviderCalendar = {
  externalId: string;
  name: string;
  /** Provider colour (`#rrggbb`) or null. */
  color: string | null;
  /** The account's main calendar — the one switched on when a source is first connected. */
  primary: boolean;
};

/** A calendar the engine asks a provider to fetch; `mapping` is the user's Notion property choice. */
export type SyncedCalendar = { id: string; externalId: string; mapping: Json | null };

/**
 * One event (or one expanded occurrence of a recurring one) in the shape of
 * an `external_events` row. Timed events carry instants (`startAt`/`endAt`,
 * ISO with offset), all-day ones local dates with an exclusive `endDate` —
 * the same rule as own events. The engine validates and drops anything that
 * would break the table's check instead of failing the whole sync.
 */
export type NormalizedExternalEvent = {
  /** Unique within the calendar; expanded occurrences use `<uid>::<recurrence-id>`. */
  externalId: string;
  icalUid: string | null;
  title: string;
  location: string | null;
  url: string | null;
  allDay: boolean;
  startAt: string | null;
  endAt: string | null;
  startDate: string | null;
  endDate: string | null;
};

/**
 * A connection opened with one source's credentials. Providers whose access
 * token expires (Google) refresh it inside the session and report the new
 * credentials through `updatedCredentials`, which the engine encrypts and
 * stores whether the sync then succeeds or not.
 */
export interface ProviderSession {
  listCalendars(): Promise<ProviderCalendar[]>;
  /** Events overlapping `window` (local days, end exclusive). */
  fetchEvents(calendar: SyncedCalendar, window: DayRange): Promise<NormalizedExternalEvent[]>;
  /** New credentials when they changed during the session, otherwise null. */
  updatedCredentials(): string | null;
}

export interface CalendarProvider {
  id: ProviderId;
  open(credentials: string): ProviderSession;
}

/**
 * What can go wrong talking to a provider, without the provider's own text:
 * `auth` = credentials rejected or revoked (user must reconnect),
 * `gone` = the link no longer works or may not be fetched (404/410, a
 * private address) — also only fixable by reconnecting,
 * `unavailable` = network/5xx, `rate_limited` = 429, `invalid_response` =
 * a payload we can't read. Anything else thrown counts as unknown.
 */
export type ProviderErrorKind = "auth" | "gone" | "unavailable" | "rate_limited" | "invalid_response";

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string = kind,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

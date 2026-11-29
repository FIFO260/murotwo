import { ProviderError, type NormalizedExternalEvent, type ProviderCalendar } from "@/lib/calendar/providers/types";
import { addDaysISO } from "@/lib/dates";
import type { TablesInsert } from "@/lib/types/database";

/** Auto-sync refreshes a source at most this often (plan F5 §7). */
export const SYNC_STALE_MS = 15 * 60 * 1000;
/** A sync that started longer ago than this is considered dead; its lease can be taken over. */
export const SYNC_LEASE_MS = 2 * 60 * 1000;

export const UNTITLED_EVENT = "(bez názvu)";
const MAX_TITLE = 500;
const MAX_LOCATION = 500;
const MAX_URL = 2000;

/** True when a source was never synced or its last sync is at least `staleMs` old. */
export function isStale(lastSyncedAt: string | null, nowISO: string, staleMs = SYNC_STALE_MS): boolean {
  if (!lastSyncedAt) return true;
  return Date.parse(nowISO) - Date.parse(lastSyncedAt) >= staleMs;
}

/** Leases started before this instant are expired. */
export function leaseCutoff(nowISO: string, leaseMs = SYNC_LEASE_MS): string {
  return new Date(Date.parse(nowISO) - leaseMs).toISOString();
}

/** Same rule the conditional `update … returning` applies in the database. */
export function canAcquireLease(syncStartedAt: string | null, nowISO: string, leaseMs = SYNC_LEASE_MS): boolean {
  if (!syncStartedAt) return true;
  return Date.parse(syncStartedAt) < Date.parse(leaseCutoff(nowISO, leaseMs));
}

export type StoredCalendar = { id: string; externalId: string; enabled: boolean };

export type CalendarPlan = {
  insert: (ProviderCalendar & { enabled: boolean })[];
  /** Name/colour refresh; the user's own colour and on/off switch stay untouched. */
  update: { id: string; name: string; providerColor: string | null }[];
  /** Gone at the provider — deleting the row cascades to its cached events. */
  remove: string[];
};

/**
 * Lines up the provider's calendar list with the stored one. New calendars
 * start switched off, except the primary one on the very first sync (a
 * fresh connection shows something without switching on every shared
 * holiday calendar).
 */
export function reconcileCalendars(stored: StoredCalendar[], remote: ProviderCalendar[]): CalendarPlan {
  const storedByExternal = new Map(stored.map((calendar) => [calendar.externalId, calendar]));
  const remoteIds = new Set<string>();
  const firstSync = stored.length === 0;
  const plan: CalendarPlan = { insert: [], update: [], remove: [] };

  for (const calendar of remote) {
    if (remoteIds.has(calendar.externalId)) continue;
    remoteIds.add(calendar.externalId);
    const existing = storedByExternal.get(calendar.externalId);
    if (existing) plan.update.push({ id: existing.id, name: calendar.name, providerColor: calendar.color });
    else plan.insert.push({ ...calendar, enabled: firstSync && calendar.primary });
  }
  plan.remove = stored.filter((calendar) => !remoteIds.has(calendar.externalId)).map((calendar) => calendar.id);
  return plan;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function clip(value: string | null, max: number): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function toInstant(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** Only web links — a `javascript:` or `data:` URL from a feed must never become an "Otvoriť v …" link. */
export function safeExternalUrl(value: string | null): string | null {
  const url = clip(value, MAX_URL);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export type ExternalEventInsert = TablesInsert<"external_events">;

/**
 * Provider events → `external_events` rows for one calendar, all stamped
 * with the run's start (`syncedAt`) so rows not seen in this run can be
 * deleted afterwards. Rows the table's check would reject are dropped
 * (a timed event ending before it starts, unparsable dates); an all-day
 * event without a valid end lasts one day. Duplicate `externalId`s keep the
 * last one — a single upsert can't touch the same row twice.
 */
export function toExternalEventRows(
  events: NormalizedExternalEvent[],
  context: { userId: string; sourceCalendarId: string; syncedAt: string },
): ExternalEventInsert[] {
  const rows = new Map<string, ExternalEventInsert>();

  for (const event of events) {
    const externalId = event.externalId.trim();
    if (!externalId) continue;
    const base = {
      user_id: context.userId,
      source_calendar_id: context.sourceCalendarId,
      external_id: externalId,
      ical_uid: clip(event.icalUid, MAX_URL),
      title: clip(event.title, MAX_TITLE) ?? UNTITLED_EVENT,
      location: clip(event.location, MAX_LOCATION),
      url: safeExternalUrl(event.url),
      synced_at: context.syncedAt,
    };

    if (event.allDay) {
      if (!event.startDate || !DATE.test(event.startDate)) continue;
      const endDate =
        event.endDate && DATE.test(event.endDate) && event.endDate > event.startDate
          ? event.endDate
          : addDaysISO(event.startDate, 1);
      rows.set(externalId, {
        ...base,
        all_day: true,
        start_date: event.startDate,
        end_date: endDate,
        start_at: null,
        end_at: null,
      });
    } else {
      const startAt = toInstant(event.startAt);
      const endAt = toInstant(event.endAt) ?? startAt;
      if (!startAt || !endAt || endAt < startAt) continue;
      rows.set(externalId, {
        ...base,
        all_day: false,
        start_at: startAt,
        end_at: endAt,
        start_date: null,
        end_date: null,
      });
    }
  }
  return [...rows.values()];
}

export type SyncErrorStatus = "error" | "reauth_required";

/**
 * Any failure → a fixed Slovak message for `last_error` and the toast. The
 * original error (which may quote provider responses or tokens) is never
 * stored, logged or returned.
 */
export function toSyncError(error: unknown): { status: SyncErrorStatus; message: string } {
  if (error instanceof ProviderError) {
    switch (error.kind) {
      case "auth":
        // Neutral wording: also an .ics link or credentials that no longer decrypt, not just a login.
        return { status: "reauth_required", message: "Prístup k zdroju vypršal — pripoj ho znova." };
      case "gone":
        return { status: "reauth_required", message: "Odkaz na kalendár už nefunguje — pridaj ho znova." };
      case "unavailable":
        return { status: "error", message: "Server zdroja je nedostupný — skúsim to neskôr." };
      case "rate_limited":
        return { status: "error", message: "Zdroj obmedzil počet požiadaviek — skúsim to neskôr." };
      case "invalid_response":
        return { status: "error", message: "Zdroj vrátil dáta, ktorým nerozumiem." };
    }
  }
  return { status: "error", message: "Synchronizácia zlyhala." };
}

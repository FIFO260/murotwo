import {
  leaseCutoff,
  reconcileCalendars,
  toExternalEventRows,
  toSyncError,
  type CalendarPlan,
  type ExternalEventInsert,
  type StoredCalendar,
  type SyncErrorStatus,
} from "@/lib/calendar/calc/sync";
import { syncWindow } from "@/lib/calendar/calc/view-range";
import type { ProviderSession, SyncedCalendar } from "@/lib/calendar/providers/types";

/**
 * Persistence the sync engine needs, kept behind an interface so the
 * orchestration is unit-tested against an in-memory store and a fake
 * provider (plan F5 §5). Production: `lib/calendar/sync/supabase-store.ts`.
 */
export interface SyncStore {
  /**
   * Atomically claims the source: sets `sync_started_at = now` only when no
   * other sync holds a lease newer than `cutoffISO`. False = someone else is
   * syncing it right now.
   */
  acquireLease(sourceId: string, nowISO: string, cutoffISO: string): Promise<boolean>;
  listCalendars(sourceId: string): Promise<(StoredCalendar & { mapping: SyncedCalendar["mapping"] })[]>;
  applyCalendarPlan(sourceId: string, plan: CalendarPlan): Promise<void>;
  upsertEvents(rows: ExternalEventInsert[]): Promise<void>;
  /** Deletes the calendar's cached events last seen before `syncedAt` (deleted or moved out of the window). */
  deleteEventsSyncedBefore(sourceCalendarId: string, syncedAt: string): Promise<void>;
  deleteAllEvents(sourceCalendarId: string): Promise<void>;
  /** Encrypts and stores credentials a provider refreshed during the run. */
  saveCredentials(sourceId: string, credentials: string): Promise<void>;
  /** Ends the run: writes the outcome and releases the lease. */
  finish(
    sourceId: string,
    outcome: { status: "connected"; lastSyncedAt: string } | { status: SyncErrorStatus; lastError: string },
  ): Promise<void>;
}

export type SyncSource = { id: string; userId: string };

export type SyncResult =
  | { outcome: "synced"; events: number }
  | { outcome: "skipped" }
  | { outcome: "failed"; status: SyncErrorStatus; message: string };

/**
 * One sync of one source (plan F5 §7): claim the lease, refresh the
 * calendar list, then per calendar (sequentially — Notion allows ~3 req/s)
 * fetch the window, upsert stamped with the run start and delete what this
 * run didn't see. Switched-off calendars lose their cache. On failure the
 * old cache stays, the source gets a sanitized Slovak error and the lease
 * is released; nothing here throws.
 */
export async function runSourceSync(input: {
  store: SyncStore;
  source: SyncSource;
  /**
   * Opens the provider session — called after the lease is taken, so a
   * failure here (credentials that can't be decrypted or parsed) is
   * recorded on the source like any other sync error.
   */
  open: () => ProviderSession;
  nowISO: string;
  todayISO: string;
}): Promise<SyncResult> {
  const { store, source, nowISO } = input;
  try {
    if (!(await store.acquireLease(source.id, nowISO, leaseCutoff(nowISO)))) return { outcome: "skipped" };
  } catch (error) {
    return { outcome: "failed", ...toSyncError(error) };
  }

  let session: ProviderSession | null = null;
  const saveRefreshedCredentials = async () => {
    const credentials = session?.updatedCredentials() ?? null;
    if (credentials !== null) {
      await store.saveCredentials(source.id, credentials);
    }
  };

  try {
    session = input.open();
    const remote = await session.listCalendars();
    await store.applyCalendarPlan(source.id, reconcileCalendars(await store.listCalendars(source.id), remote));

    const window = syncWindow(input.todayISO);
    let events = 0;
    for (const calendar of await store.listCalendars(source.id)) {
      if (!calendar.enabled) {
        await store.deleteAllEvents(calendar.id);
        continue;
      }
      const rows = toExternalEventRows(await session.fetchEvents(calendar, window), {
        userId: source.userId,
        sourceCalendarId: calendar.id,
        syncedAt: nowISO,
      });
      await store.upsertEvents(rows);
      await store.deleteEventsSyncedBefore(calendar.id, nowISO);
      events += rows.length;
    }

    await saveRefreshedCredentials();
    await store.finish(source.id, { status: "connected", lastSyncedAt: nowISO });
    return { outcome: "synced", events };
  } catch (error) {
    const failure = toSyncError(error);
    // Best effort: a refreshed token is still worth keeping, and the lease
    // must be released even if the database is what failed.
    await saveRefreshedCredentials().catch(() => {});
    await store.finish(source.id, { status: failure.status, lastError: failure.message }).catch(() => {});
    return { outcome: "failed", ...failure };
  }
}

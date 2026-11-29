import { describe, expect, it } from "vitest";

import type { CalendarPlan, ExternalEventInsert } from "@/lib/calendar/calc/sync";
import { runSourceSync, type SyncStore } from "@/lib/calendar/sync/engine";
import {
  ProviderError,
  type CalendarProvider,
  type NormalizedExternalEvent,
  type ProviderCalendar,
} from "@/lib/calendar/providers/types";

const now = "2026-11-18T10:00:00.000Z";
const earlier = "2026-11-18T09:00:00.000Z";
const source = { id: "source-1", userId: "user-1" };
const credentials = "token-1";

type Calendar = { id: string; externalId: string; enabled: boolean; mapping: null; name: string };
type SourceState = {
  syncStartedAt: string | null;
  status: string;
  lastError: string | null;
  lastSyncedAt: string | null;
  credentials: string;
};

/** In-memory `SyncStore` with the same semantics as the Supabase one. */
function memoryStore(initial: { calendars?: Calendar[]; events?: ExternalEventInsert[]; syncStartedAt?: string } = {}) {
  let nextId = 1;
  const state = {
    source: {
      syncStartedAt: initial.syncStartedAt ?? null,
      status: "connected",
      lastError: null,
      lastSyncedAt: null,
      credentials,
    } as SourceState,
    calendars: [...(initial.calendars ?? [])],
    events: [...(initial.events ?? [])],
    failUpsert: false,
  };

  const store: SyncStore = {
    async acquireLease(_sourceId, nowISO, cutoffISO) {
      const held = state.source.syncStartedAt;
      if (held !== null && held >= cutoffISO) return false;
      state.source.syncStartedAt = nowISO;
      return true;
    },
    async listCalendars() {
      return state.calendars.map(({ id, externalId, enabled, mapping }) => ({ id, externalId, enabled, mapping }));
    },
    async applyCalendarPlan(_sourceId, plan: CalendarPlan) {
      state.calendars = state.calendars.filter((calendar) => !plan.remove.includes(calendar.id));
      state.events = state.events.filter((event) => !plan.remove.includes(event.source_calendar_id));
      for (const update of plan.update) {
        state.calendars.find((calendar) => calendar.id === update.id)!.name = update.name;
      }
      for (const insert of plan.insert) {
        state.calendars.push({
          id: `cal-${nextId++}`,
          externalId: insert.externalId,
          enabled: insert.enabled,
          mapping: null,
          name: insert.name,
        });
      }
    },
    async upsertEvents(rows) {
      if (state.failUpsert) throw new Error("db down: password=hunter2");
      for (const row of rows) {
        const index = state.events.findIndex(
          (event) => event.source_calendar_id === row.source_calendar_id && event.external_id === row.external_id,
        );
        if (index >= 0) state.events[index] = row;
        else state.events.push(row);
      }
    },
    async deleteEventsSyncedBefore(calendarId, syncedAt) {
      state.events = state.events.filter(
        (event) => event.source_calendar_id !== calendarId || event.synced_at >= syncedAt,
      );
    },
    async deleteAllEvents(calendarId) {
      state.events = state.events.filter((event) => event.source_calendar_id !== calendarId);
    },
    async saveCredentials(_sourceId, credentials) {
      state.source.credentials = credentials;
    },
    async finish(_sourceId, outcome) {
      state.source.syncStartedAt = null;
      state.source.status = outcome.status;
      if (outcome.status === "connected") {
        state.source.lastSyncedAt = outcome.lastSyncedAt;
        state.source.lastError = null;
      } else {
        state.source.lastError = outcome.lastError;
      }
    },
  };
  return { store, state };
}

function event(externalId: string, title = externalId): NormalizedExternalEvent {
  return {
    externalId,
    icalUid: null,
    title,
    location: null,
    url: null,
    allDay: false,
    startAt: "2026-11-19T08:00:00.000Z",
    endAt: "2026-11-19T09:00:00.000Z",
    startDate: null,
    endDate: null,
  };
}

/** Provider serving fixed calendars/events; records which calendars and windows were fetched. */
function fakeProvider(options: {
  calendars: ProviderCalendar[];
  events?: Record<string, NormalizedExternalEvent[]>;
  fail?: { on: "list" | "fetch"; error: unknown };
  refreshTo?: string;
}) {
  const fetched: { externalId: string; window: { startISO: string; endISO: string } }[] = [];
  const provider: CalendarProvider = {
    id: "google",
    open(credentials) {
      let current = credentials;
      return {
        async listCalendars() {
          if (options.refreshTo) current = options.refreshTo;
          if (options.fail?.on === "list") throw options.fail.error;
          return options.calendars;
        },
        async fetchEvents(calendar, window) {
          fetched.push({ externalId: calendar.externalId, window });
          if (options.fail?.on === "fetch") throw options.fail.error;
          return options.events?.[calendar.externalId] ?? [];
        },
        updatedCredentials: () => (current === credentials ? null : current),
      };
    },
  };
  return { provider, fetched };
}

const run = (store: SyncStore, provider: CalendarProvider) =>
  runSourceSync({ store, open: () => provider.open(credentials), source, nowISO: now, todayISO: "2026-11-18" });

const primary = { externalId: "primary", name: "the owner", color: "#039be5", primary: true };
const holidays = { externalId: "holidays", name: "Sviatky", color: null, primary: false };

describe("runSourceSync", () => {
  it("connects a new source: primary calendar on, the sync window fetched, events cached", async () => {
    const { store, state } = memoryStore();
    const { provider, fetched } = fakeProvider({
      calendars: [primary, holidays],
      events: { primary: [event("a"), event("b")], holidays: [event("x")] },
    });

    const result = await run(store, provider);

    expect(result).toEqual({ outcome: "synced", events: 2 });
    expect(state.calendars.map((calendar) => [calendar.externalId, calendar.enabled])).toEqual([
      ["primary", true],
      ["holidays", false],
    ]);
    expect(fetched).toEqual([{ externalId: "primary", window: { startISO: "2026-10-18", endISO: "2027-05-18" } }]);
    expect(state.events.map((row) => [row.external_id, row.synced_at])).toEqual([
      ["a", now],
      ["b", now],
    ]);
    expect(state.source).toMatchObject({
      status: "connected",
      lastSyncedAt: now,
      lastError: null,
      syncStartedAt: null,
    });
  });

  it("updates changed events and deletes ones the provider no longer returns", async () => {
    const { store, state } = memoryStore({
      calendars: [{ id: "cal-p", externalId: "primary", enabled: true, mapping: null, name: "the owner" }],
      events: [
        { ...row("cal-p", "kept"), title: "starý názov" },
        row("cal-p", "deleted-at-google"),
      ],
    });
    const { provider } = fakeProvider({ calendars: [primary], events: { primary: [event("kept", "nový názov")] } });

    await run(store, provider);

    expect(state.events.map((e) => [e.external_id, e.title])).toEqual([["kept", "nový názov"]]);
  });

  it("clears the cache of a switched-off calendar without fetching it", async () => {
    const { store, state } = memoryStore({
      calendars: [{ id: "cal-h", externalId: "holidays", enabled: false, mapping: null, name: "Sviatky" }],
      events: [row("cal-h", "old")],
    });
    const { provider, fetched } = fakeProvider({ calendars: [holidays] });

    await run(store, provider);

    expect(fetched).toEqual([]);
    expect(state.events).toEqual([]);
  });

  it("drops a calendar deleted at the provider together with its events", async () => {
    const { store, state } = memoryStore({
      calendars: [
        { id: "cal-p", externalId: "primary", enabled: true, mapping: null, name: "the owner" },
        { id: "cal-gone", externalId: "gone", enabled: true, mapping: null, name: "Starý" },
      ],
      events: [row("cal-gone", "x")],
    });
    const { provider } = fakeProvider({ calendars: [primary] });

    await run(store, provider);

    expect(state.calendars.map((calendar) => calendar.id)).toEqual(["cal-p"]);
    expect(state.events).toEqual([]);
  });

  it("skips while another sync holds a fresh lease, takes over an expired one", async () => {
    const busy = memoryStore({ syncStartedAt: "2026-11-18T09:59:00.000Z" });
    const { provider, fetched } = fakeProvider({ calendars: [primary] });
    expect(await run(busy.store, provider)).toEqual({
      outcome: "skipped",
    });
    expect(fetched).toEqual([]);
    expect(busy.state.source.syncStartedAt).toBe("2026-11-18T09:59:00.000Z");

    const dead = memoryStore({ syncStartedAt: "2026-11-18T09:50:00.000Z" });
    const result = await run(dead.store, provider);
    expect(result.outcome).toBe("synced");
    expect(dead.state.source.syncStartedAt).toBeNull();
  });

  it("asks for a reconnect on rejected credentials and keeps the old cache", async () => {
    const { store, state } = memoryStore({
      calendars: [{ id: "cal-p", externalId: "primary", enabled: true, mapping: null, name: "the owner" }],
      events: [row("cal-p", "cached")],
    });
    const { provider } = fakeProvider({
      calendars: [primary],
      fail: { on: "fetch", error: new ProviderError("auth") },
    });

    const result = await run(store, provider);

    expect(result).toEqual({
      outcome: "failed",
      status: "reauth_required",
      message: "Prístup k zdroju vypršal — pripoj ho znova.",
    });
    expect(state.events.map((e) => e.external_id)).toEqual(["cached"]);
    expect(state.source).toMatchObject({ status: "reauth_required", syncStartedAt: null, lastSyncedAt: null });
  });

  it("stores only a generic message when the database fails, and releases the lease", async () => {
    const { store, state } = memoryStore();
    state.failUpsert = true;
    const { provider } = fakeProvider({ calendars: [primary], events: { primary: [event("a")] } });

    const result = await run(store, provider);

    expect(result).toEqual({ outcome: "failed", status: "error", message: "Synchronizácia zlyhala." });
    expect(state.source.lastError).toBe("Synchronizácia zlyhala.");
    expect(JSON.stringify(state)).not.toContain("hunter2");
    expect(state.source.syncStartedAt).toBeNull();
  });

  it("keeps refreshed credentials, also when the sync then fails", async () => {
    const ok = memoryStore();
    await runSourceSync({
      store: ok.store,
      open: () => fakeProvider({ calendars: [primary], refreshTo: "token-2" }).provider.open(credentials),
      source,
      nowISO: now,
      todayISO: "2026-11-18",
    });
    expect(ok.state.source.credentials).toBe("token-2");

    const failing = memoryStore();
    await runSourceSync({
      store: failing.store,
      open: () =>
        fakeProvider({
          calendars: [primary],
          refreshTo: "token-3",
          fail: { on: "fetch", error: new ProviderError("unavailable") },
        }).provider.open(credentials),
      source,
      nowISO: now,
      todayISO: "2026-11-18",
    });
    expect(failing.state.source.credentials).toBe("token-3");
    expect(failing.state.source.status).toBe("error");
  });

  it("records a failure to open the session (undecryptable credentials) and releases the lease", async () => {
    const { store, state } = memoryStore();
    const provider: CalendarProvider = {
      id: "google",
      open() {
        throw new SyntaxError("Unexpected token in JSON");
      },
    };

    const result = await run(store, provider);

    expect(result.outcome).toBe("failed");
    expect(state.source.syncStartedAt).toBeNull();
  });
});

function row(calendarId: string, externalId: string): ExternalEventInsert {
  return {
    user_id: "user-1",
    source_calendar_id: calendarId,
    external_id: externalId,
    title: externalId,
    all_day: false,
    start_at: "2026-11-19T08:00:00.000Z",
    end_at: "2026-11-19T09:00:00.000Z",
    synced_at: earlier,
  };
}

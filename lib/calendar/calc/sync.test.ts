import { describe, expect, it } from "vitest";

import {
  UNTITLED_EVENT,
  canAcquireLease,
  isStale,
  leaseCutoff,
  reconcileCalendars,
  safeExternalUrl,
  toExternalEventRows,
  toSyncError,
} from "@/lib/calendar/calc/sync";
import { ProviderError, type NormalizedExternalEvent } from "@/lib/calendar/providers/types";

const now = "2026-11-18T10:00:00.000Z";
const context = { userId: "user-1", sourceCalendarId: "cal-1", syncedAt: now };

function timed(externalId: string, startAt: string | null, endAt: string | null): NormalizedExternalEvent {
  return {
    externalId,
    icalUid: null,
    title: externalId,
    location: null,
    url: null,
    allDay: false,
    startAt,
    endAt,
    startDate: null,
    endDate: null,
  };
}

function allDay(externalId: string, startDate: string | null, endDate: string | null): NormalizedExternalEvent {
  return { ...timed(externalId, null, null), allDay: true, startDate, endDate };
}

describe("isStale", () => {
  it("treats a never-synced source as stale", () => {
    expect(isStale(null, now)).toBe(true);
  });

  it("flips exactly at 15 minutes", () => {
    expect(isStale("2026-11-18T09:45:00.001Z", now)).toBe(false);
    expect(isStale("2026-11-18T09:45:00.000Z", now)).toBe(true);
  });
});

describe("lease", () => {
  it("is free without a running sync", () => {
    expect(canAcquireLease(null, now)).toBe(true);
  });

  it("blocks for 2 minutes, then can be taken over", () => {
    expect(leaseCutoff(now)).toBe("2026-11-18T09:58:00.000Z");
    expect(canAcquireLease("2026-11-18T09:59:00.000Z", now)).toBe(false);
    expect(canAcquireLease("2026-11-18T09:58:00.000Z", now)).toBe(false);
    expect(canAcquireLease("2026-11-18T09:57:59.999Z", now)).toBe(true);
  });
});

describe("reconcileCalendars", () => {
  const primary = { externalId: "me@gmail.com", name: "the owner", color: "#039be5", primary: true };
  const holidays = { externalId: "sk#holiday", name: "Sviatky", color: "#0b8043", primary: false };

  it("switches on only the primary calendar on the first sync", () => {
    expect(reconcileCalendars([], [primary, holidays])).toEqual({
      insert: [
        { ...primary, enabled: true },
        { ...holidays, enabled: false },
      ],
      update: [],
      remove: [],
    });
  });

  it("adds later calendars switched off, refreshes names and drops vanished ones", () => {
    const stored = [
      { id: "a", externalId: "me@gmail.com", enabled: true },
      { id: "b", externalId: "deleted", enabled: true },
    ];
    expect(reconcileCalendars(stored, [{ ...primary, name: "Premenovaný" }, holidays])).toEqual({
      insert: [{ ...holidays, enabled: false }],
      update: [{ id: "a", name: "Premenovaný", providerColor: "#039be5" }],
      remove: ["b"],
    });
  });

  it("ignores a calendar listed twice", () => {
    expect(reconcileCalendars([], [primary, primary]).insert).toHaveLength(1);
  });
});

describe("safeExternalUrl", () => {
  it("keeps web links only", () => {
    expect(safeExternalUrl("https://calendar.google.com/event?eid=x")).toBe("https://calendar.google.com/event?eid=x");
    expect(safeExternalUrl("http://example.com")).toBe("http://example.com/");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,x")).toBeNull();
    expect(safeExternalUrl("not a url")).toBeNull();
    expect(safeExternalUrl("  ")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe("toExternalEventRows", () => {
  it("maps a timed event to a row stamped with the run start", () => {
    const [row] = toExternalEventRows(
      [{ ...timed("e1", "2026-11-18T09:00:00+01:00", "2026-11-18T10:00:00+01:00"), icalUid: "uid-1" }],
      context,
    );
    expect(row).toEqual({
      user_id: "user-1",
      source_calendar_id: "cal-1",
      external_id: "e1",
      ical_uid: "uid-1",
      title: "e1",
      location: null,
      url: null,
      synced_at: now,
      all_day: false,
      start_at: "2026-11-18T08:00:00.000Z",
      end_at: "2026-11-18T09:00:00.000Z",
      start_date: null,
      end_date: null,
    });
  });

  it("keeps zero-length events and gives a missing end the start", () => {
    const rows = toExternalEventRows(
      [timed("same", "2026-11-18T09:00:00Z", "2026-11-18T09:00:00Z"), timed("open", "2026-11-18T09:00:00Z", null)],
      context,
    );
    expect(rows.map((row) => [row.start_at, row.end_at])).toEqual([
      ["2026-11-18T09:00:00.000Z", "2026-11-18T09:00:00.000Z"],
      ["2026-11-18T09:00:00.000Z", "2026-11-18T09:00:00.000Z"],
    ]);
  });

  it("drops rows the table check would reject", () => {
    const rows = toExternalEventRows(
      [
        timed("backwards", "2026-11-18T10:00:00Z", "2026-11-18T09:00:00Z"),
        timed("garbage", "zajtra", "2026-11-18T09:00:00Z"),
        allDay("no-start", null, "2026-11-19"),
        allDay("bad-date", "18. 11. 2026", null),
        timed("   ", "2026-11-18T09:00:00Z", "2026-11-18T10:00:00Z"),
      ],
      context,
    );
    expect(rows).toEqual([]);
  });

  it("gives an all-day event without a valid end one day", () => {
    const rows = toExternalEventRows(
      [
        allDay("a", "2026-11-18", null),
        allDay("b", "2026-11-18", "2026-11-18"),
        allDay("c", "2026-11-18", "2026-11-21"),
      ],
      context,
    );
    expect(rows.map((row) => [row.start_date, row.end_date, row.start_at])).toEqual([
      ["2026-11-18", "2026-11-19", null],
      ["2026-11-18", "2026-11-19", null],
      ["2026-11-18", "2026-11-21", null],
    ]);
  });

  it("names untitled events, trims text and strips unsafe links", () => {
    const [row] = toExternalEventRows(
      [
        {
          ...timed("e1", "2026-11-18T09:00:00Z", "2026-11-18T10:00:00Z"),
          title: "   ",
          location: "  Učebňa A  ",
          url: "javascript:alert(1)",
        },
      ],
      context,
    );
    expect(row).toMatchObject({ title: UNTITLED_EVENT, location: "Učebňa A", url: null });
    const [long] = toExternalEventRows(
      [{ ...timed("e2", "2026-11-18T09:00:00Z", "2026-11-18T10:00:00Z"), title: "x".repeat(2000) }],
      context,
    );
    expect(long.title).toHaveLength(500);
  });

  it("keeps the last copy of a duplicated id (one upsert can't hit a row twice)", () => {
    const rows = toExternalEventRows(
      [
        { ...timed("dup", "2026-11-18T09:00:00Z", "2026-11-18T10:00:00Z"), title: "old" },
        { ...timed("dup", "2026-11-18T09:00:00Z", "2026-11-18T10:00:00Z"), title: "new" },
      ],
      context,
    );
    expect(rows.map((row) => row.title)).toEqual(["new"]);
  });
});

describe("toSyncError", () => {
  it("asks for a reconnect when credentials are rejected", () => {
    expect(toSyncError(new ProviderError("auth"))).toEqual({
      status: "reauth_required",
      message: "Prístup k zdroju vypršal — pripoj ho znova.",
    });
  });

  it("maps provider failures to fixed Slovak messages", () => {
    expect(toSyncError(new ProviderError("gone"))).toEqual({
      status: "reauth_required",
      message: "Odkaz na kalendár už nefunguje — pridaj ho znova.",
    });
    expect(toSyncError(new ProviderError("unavailable")).status).toBe("error");
    expect(toSyncError(new ProviderError("rate_limited")).message).toContain("obmedzil");
    expect(toSyncError(new ProviderError("invalid_response")).message).toContain("nerozumiem");
  });

  it("never passes the original message on", () => {
    const leaky = new Error("invalid_grant: refresh_token=1//0abc…");
    expect(toSyncError(leaky)).toEqual({ status: "error", message: "Synchronizácia zlyhala." });
    expect(JSON.stringify(toSyncError(new ProviderError("auth", "token 1//0abc")))).not.toContain("1//0abc");
  });
});

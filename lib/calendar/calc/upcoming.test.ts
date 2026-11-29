import { describe, expect, it } from "vitest";

import { fromOwnOccurrence, fromTask, type CalendarItem } from "@/lib/calendar/calc/items";
import { upcomingItems } from "@/lib/calendar/calc/upcoming";
import { formatSyncedAgo, formatTimeRange, formatWhen } from "@/lib/calendar/format";
import { wallTimeToInstant } from "@/lib/calendar/time";

function timed(id: string, date: string, start: string, end: string): CalendarItem {
  return fromOwnOccurrence(
    { title: id, color: null, tag: null, location: null, note: null, rrule: null, checkupId: null },
    {
      eventId: id,
      occurrenceDateISO: date,
      allDay: false,
      startAt: wallTimeToInstant(date, start),
      endAt: wallTimeToInstant(date, end),
      startDate: null,
      endDate: null,
    },
  );
}

function allDay(id: string, startDate: string, endDate: string): CalendarItem {
  return fromOwnOccurrence(
    { title: id, color: null, tag: null, location: null, note: null, rrule: null, checkupId: null },
    { eventId: id, occurrenceDateISO: startDate, allDay: true, startAt: null, endAt: null, startDate, endDate },
  );
}

const now = wallTimeToInstant("2026-11-17", "10:00");

describe("upcomingItems", () => {
  const items = [
    timed("past", "2026-11-17", "08:00", "09:00"),
    timed("ongoing", "2026-11-17", "09:30", "10:30"),
    timed("later", "2026-11-17", "14:00", "15:00"),
    allDay("trip", "2026-11-16", "2026-11-19"),
    timed("nextWeek", "2026-11-24", "08:00", "09:00"),
    fromTask({ id: "t", title: "t", status: "todo", parent_id: null, due_date: "2026-11-17", due_time: null })!,
  ];

  it("keeps ongoing and future events within the horizon, never tasks", () => {
    expect(upcomingItems(items, now, { days: 7, limit: 10 }).map((item) => item.title)).toEqual([
      "trip",
      "ongoing",
      "later",
    ]);
  });

  it("respects the limit", () => {
    expect(upcomingItems(items, now, { days: 8, limit: 2 }).map((item) => item.title)).toEqual(["trip", "ongoing"]);
  });
});

describe("formatWhen / formatTimeRange", () => {
  it("formats relative times", () => {
    expect(formatWhen(timed("x", "2026-11-17", "09:30", "10:30"), now)).toBe("prebieha");
    expect(formatWhen(timed("x", "2026-11-17", "10:25", "11:00"), now)).toBe("o 25 min");
    expect(formatWhen(timed("x", "2026-11-17", "14:00", "15:00"), now)).toBe("dnes 14:00");
    expect(formatWhen(timed("x", "2026-11-18", "08:00", "09:00"), now)).toBe("zajtra 8:00");
    expect(formatWhen(timed("x", "2026-11-19", "08:05", "09:00"), now)).toBe("št 8:05");
    expect(formatWhen(timed("x", "2026-12-19", "08:00", "09:00"), now)).toBe("19. 12. 8:00");
  });

  it("formats all-day items", () => {
    expect(formatWhen(allDay("x", "2026-11-16", "2026-11-19"), now)).toBe("dnes");
    expect(formatWhen(allDay("x", "2026-11-18", "2026-11-19"), now)).toBe("zajtra");
    expect(formatWhen(allDay("x", "2026-11-21", "2026-11-22"), now)).toBe("so");
  });

  it("formats time ranges", () => {
    expect(formatTimeRange(timed("x", "2026-11-17", "08:00", "09:30"))).toBe("8:00–9:30");
    expect(formatTimeRange(allDay("x", "2026-11-17", "2026-11-18"))).toBe("celý deň");
  });
});

describe("formatPeriodTitle / formatLongDay", () => {
  it("formats each view's title", async () => {
    const { formatLongDay, formatPeriodTitle } = await import("@/lib/calendar/format");
    expect(formatLongDay("2026-11-17")).toBe("Utorok 17. novembra");
    expect(formatPeriodTitle("mesiac", "2026-11-17", "2026-10-26", "2026-12-06")).toBe("November 2026");
    expect(formatPeriodTitle("tyzden", "2026-11-17", "2026-11-16", "2026-11-22")).toBe("16.–22. novembra 2026");
    expect(formatPeriodTitle("tyzden", "2026-12-01", "2026-11-30", "2026-12-06")).toBe("30. 11. – 6. 12. 2026");
    expect(formatPeriodTitle("tyzden", "2027-01-01", "2026-12-28", "2027-01-03")).toBe("28. 12. 2026 – 3. 1. 2027");
    expect(formatPeriodTitle("den", "2026-11-17", "2026-11-17", "2026-11-17")).toBe("Utorok 17. novembra 2026");
  });
});

describe("formatItemLabel", () => {
  it("joins title, day, time, place and source", async () => {
    const { formatItemLabel } = await import("@/lib/calendar/format");
    const item = { ...timed("Matematika 2", "2026-11-17", "08:00", "09:30"), location: "A-215" };
    expect(formatItemLabel(item)).toBe("Matematika 2, utorok 17. novembra 8:00–9:30, A-215, Vlastné");
  });
});

describe("formatSyncedAgo", () => {
  it("formats the age of the last sync", () => {
    expect(formatSyncedAgo(null, now)).toBe("ešte nesynchronizované");
    expect(formatSyncedAgo(wallTimeToInstant("2026-11-17", "09:59"), now)).toBe("pred 1 min");
    expect(formatSyncedAgo(now, now)).toBe("práve teraz");
    expect(formatSyncedAgo(wallTimeToInstant("2026-11-17", "09:15"), now)).toBe("pred 45 min");
    expect(formatSyncedAgo(wallTimeToInstant("2026-11-17", "06:30"), now)).toBe("pred 3 h");
    expect(formatSyncedAgo(wallTimeToInstant("2026-11-16", "14:05"), now)).toBe("včera 14:05");
    expect(formatSyncedAgo(wallTimeToInstant("2026-11-12", "14:05"), now)).toBe("12. 11. 14:05");
  });
});

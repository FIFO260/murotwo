import { describe, expect, it, vi } from "vitest";

import {
  daysBetweenISO,
  lastNDaysISO,
  lastNMonthsISO,
  nextMonthISO,
  previousMonthISO,
  startOfMonthISO,
  toLocalISODate,
  toLocalISODateFromInstant,
  todayInTimeZone,
} from "@/lib/dates";

describe("toLocalISODate", () => {
  it("pads single-digit months and days", () => {
    expect(toLocalISODate(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("does not shift the day like toISOString would near midnight in CET", () => {
    // Local midnight on 2026-03-01 would, if first converted to UTC (CET is
    // UTC+1), incorrectly read back as the last day of February.
    const localMidnight = new Date(2026, 2, 1, 0, 0, 0);
    expect(toLocalISODate(localMidnight)).toBe("2026-03-01");
  });
});

describe("todayInTimeZone", () => {
  it("resolves the date in Europe/Bratislava regardless of the process TZ", () => {
    // 23:30 UTC on 2026-06-14 is already 2026-06-15 in Europe/Bratislava (CEST, UTC+2).
    vi.setSystemTime(new Date("2026-06-14T23:30:00Z"));
    const today = todayInTimeZone();
    expect(toLocalISODate(today)).toBe("2026-06-15");
    vi.useRealTimers();
  });

  it("accepts an explicit timezone override", () => {
    vi.setSystemTime(new Date("2026-06-14T23:30:00Z"));
    const today = todayInTimeZone("UTC");
    expect(toLocalISODate(today)).toBe("2026-06-14");
    vi.useRealTimers();
  });
});

describe("toLocalISODateFromInstant", () => {
  it("resolves a timestamptz-style instant in Europe/Bratislava, not a naive UTC slice", () => {
    // 23:30 UTC on 2026-06-14 is already 2026-06-15 in Europe/Bratislava
    // (CEST, UTC+2) — a naive `isoInstant.slice(0, 10)` would wrongly read
    // "2026-06-14" straight off the UTC string.
    expect(toLocalISODateFromInstant("2026-06-14T23:30:00Z")).toBe("2026-06-15");
  });

  it("resolves correctly either side of the spring DST transition (Europe/Bratislava, 2026-03-29)", () => {
    // CET->CEST at 01:00 UTC on 2026-03-29 (02:00 CET becomes 03:00 CEST).
    // 00:30 UTC is still 2026-03-29 01:30 CET; 01:30 UTC is already
    // 2026-03-29 03:30 CEST — both land on the same calendar day, which a
    // fixed-offset calculation could get wrong right at the seam.
    expect(toLocalISODateFromInstant("2026-03-29T00:30:00Z")).toBe("2026-03-29");
    expect(toLocalISODateFromInstant("2026-03-29T01:30:00Z")).toBe("2026-03-29");
  });

  it("resolves correctly either side of the autumn DST transition (Europe/Bratislava, 2026-10-25)", () => {
    // CEST->CET at 01:00 UTC on 2026-10-25 (03:00 CEST becomes 02:00 CET).
    expect(toLocalISODateFromInstant("2026-10-24T22:30:00Z")).toBe("2026-10-25");
    expect(toLocalISODateFromInstant("2026-10-25T21:30:00Z")).toBe("2026-10-25");
    // Just past midnight UTC the next day is already 2026-10-26 CET (UTC+1).
    expect(toLocalISODateFromInstant("2026-10-25T23:30:00Z")).toBe("2026-10-26");
  });
});

describe("startOfMonthISO", () => {
  it("returns the first day of the given date's month", () => {
    expect(startOfMonthISO(new Date(2026, 4, 17))).toBe("2026-05-01");
  });
});

describe("previousMonthISO", () => {
  it("returns the previous month for a mid-year month", () => {
    expect(previousMonthISO("2026-05-01")).toBe("2026-04-01");
  });

  it("rolls back across a year boundary", () => {
    expect(previousMonthISO("2026-01-01")).toBe("2025-12-01");
  });
});

describe("nextMonthISO", () => {
  it("returns the next month for a mid-year month", () => {
    expect(nextMonthISO("2026-05-01")).toBe("2026-06-01");
  });

  it("rolls forward across a year boundary", () => {
    expect(nextMonthISO("2026-12-01")).toBe("2027-01-01");
  });
});

describe("lastNDaysISO", () => {
  it("returns count days ending at referenceDate, oldest first", () => {
    expect(lastNDaysISO(3, new Date(2026, 0, 10))).toEqual(["2026-01-08", "2026-01-09", "2026-01-10"]);
  });

  it("crosses a month boundary correctly", () => {
    expect(lastNDaysISO(3, new Date(2026, 1, 1))).toEqual(["2026-01-30", "2026-01-31", "2026-02-01"]);
  });
});

describe("lastNMonthsISO", () => {
  it("returns count months ending at the reference month, oldest first", () => {
    expect(lastNMonthsISO(3, "2026-03-01")).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });

  it("crosses a year boundary", () => {
    expect(lastNMonthsISO(3, "2026-01-01")).toEqual(["2025-11-01", "2025-12-01", "2026-01-01"]);
  });

  it("returns just the reference month for count=1", () => {
    expect(lastNMonthsISO(1, "2026-06-01")).toEqual(["2026-06-01"]);
  });
});

describe("daysBetweenISO", () => {
  it("is positive when toISO is after fromISO", () => {
    expect(daysBetweenISO("2026-01-01", "2026-01-05")).toBe(4);
  });

  it("is negative when toISO is before fromISO (overdue)", () => {
    expect(daysBetweenISO("2026-01-10", "2026-01-05")).toBe(-5);
  });

  it("is zero for the same date", () => {
    expect(daysBetweenISO("2026-01-01", "2026-01-01")).toBe(0);
  });
});

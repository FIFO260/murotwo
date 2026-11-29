import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { addDaysISO } from "@/lib/dates";
import {
  formatTimeHHmm,
  instantToWall,
  isNonexistentLocalTime,
  parseTimeHHmm,
  wallTimeToInstant,
} from "@/lib/calendar/time";

describe("parseTimeHHmm / formatTimeHHmm", () => {
  it("round-trips", () => {
    expect(parseTimeHHmm("00:00")).toBe(0);
    expect(parseTimeHHmm("08:15")).toBe(495);
    expect(parseTimeHHmm("23:59")).toBe(1439);
    expect(formatTimeHHmm(495)).toBe("08:15");
    expect(formatTimeHHmm(0)).toBe("00:00");
  });

  it("rejects malformed input", () => {
    expect(() => parseTimeHHmm("8:15")).toThrow();
    expect(() => parseTimeHHmm("24:00")).toThrow();
    expect(() => parseTimeHHmm("12:60")).toThrow();
  });
});

describe("wallTimeToInstant / instantToWall", () => {
  it("uses CET in winter and CEST in summer", () => {
    expect(wallTimeToInstant("2026-01-15", "08:00")).toBe("2026-01-15T07:00:00.000Z");
    expect(wallTimeToInstant("2026-07-15", "08:00")).toBe("2026-07-15T06:00:00.000Z");
  });

  it("keeps 08:00 local on both sides of the DST transitions", () => {
    expect(wallTimeToInstant("2026-03-28", "08:00")).toBe("2026-03-28T07:00:00.000Z");
    expect(wallTimeToInstant("2026-03-30", "08:00")).toBe("2026-03-30T06:00:00.000Z");
    expect(wallTimeToInstant("2026-10-24", "08:00")).toBe("2026-10-24T06:00:00.000Z");
    expect(wallTimeToInstant("2026-10-26", "08:00")).toBe("2026-10-26T07:00:00.000Z");
  });

  it("moves a nonexistent spring-forward time forward by the gap", () => {
    const instant = wallTimeToInstant("2026-03-29", "02:30");
    expect(instantToWall(instant)).toEqual({ dateISO: "2026-03-29", minutes: 3 * 60 + 30 });
    expect(isNonexistentLocalTime("2026-03-29", "02:30")).toBe(true);
    expect(isNonexistentLocalTime("2026-03-29", "03:00")).toBe(false);
    expect(isNonexistentLocalTime("2026-03-29", "01:59")).toBe(false);
  });

  it("resolves an ambiguous fall-back time to the first (CEST) occurrence", () => {
    expect(wallTimeToInstant("2026-10-25", "02:30")).toBe("2026-10-25T00:30:00.000Z");
    expect(isNonexistentLocalTime("2026-10-25", "02:30")).toBe(false);
    // The second (CET) 02:30 instant also reads back as 02:30 local.
    expect(instantToWall("2026-10-25T01:30:00.000Z")).toEqual({ dateISO: "2026-10-25", minutes: 150 });
  });

  it("reads the local date near midnight, never the UTC date", () => {
    expect(instantToWall("2026-11-16T23:30:00.000Z")).toEqual({ dateISO: "2026-11-17", minutes: 30 });
    expect(instantToWall("2026-06-30T22:15:00.000Z")).toEqual({ dateISO: "2026-07-01", minutes: 15 });
  });
});

describe("independence from the host timezone", () => {
  const originalTz = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = "America/Los_Angeles";
  });
  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it("gives the same answers when the process runs in another zone", () => {
    expect(wallTimeToInstant("2026-03-30", "08:00")).toBe("2026-03-30T06:00:00.000Z");
    expect(instantToWall("2026-11-16T23:30:00.000Z")).toEqual({ dateISO: "2026-11-17", minutes: 30 });
    expect(wallTimeToInstant("2026-10-25", "02:30")).toBe("2026-10-25T00:30:00.000Z");
    expect(isNonexistentLocalTime("2026-03-29", "02:30")).toBe(true);
  });
});

describe("addDaysISO", () => {
  it("does calendar math across DST and month ends", () => {
    expect(addDaysISO("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDaysISO("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2028-03-01", -1)).toBe("2028-02-29");
  });
});

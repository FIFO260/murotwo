import { describe, expect, it } from "vitest";

import { daysInRange, getViewRange, isRangeWithin, shiftAnchor, syncWindow } from "@/lib/calendar/calc/view-range";

describe("getViewRange", () => {
  it("month = 6 Monday-first weeks starting at the Monday on/before the 1st", () => {
    // 1. 11. 2026 is a Sunday → grid starts Monday 26. 10.
    expect(getViewRange("mesiac", "2026-11-17")).toEqual({ startISO: "2026-10-26", endISO: "2026-12-07" });
    // 1. 6. 2026 is a Monday → grid starts on the 1st itself
    expect(getViewRange("mesiac", "2026-06-30")).toEqual({ startISO: "2026-06-01", endISO: "2026-07-13" });
    expect(daysInRange(getViewRange("mesiac", "2026-02-10"))).toHaveLength(42);
  });

  it("week = Monday to Sunday, from any day inside it", () => {
    expect(getViewRange("tyzden", "2026-11-17")).toEqual({ startISO: "2026-11-16", endISO: "2026-11-23" });
    expect(getViewRange("tyzden", "2026-11-22")).toEqual({ startISO: "2026-11-16", endISO: "2026-11-23" });
    expect(getViewRange("tyzden", "2026-11-16")).toEqual({ startISO: "2026-11-16", endISO: "2026-11-23" });
  });

  it("weeks containing a DST change still have exactly 7 days", () => {
    expect(daysInRange(getViewRange("tyzden", "2026-03-29"))).toEqual([
      "2026-03-23",
      "2026-03-24",
      "2026-03-25",
      "2026-03-26",
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
    ]);
    expect(getViewRange("tyzden", "2026-10-25")).toEqual({ startISO: "2026-10-19", endISO: "2026-10-26" });
  });

  it("week crossing the year end", () => {
    expect(getViewRange("tyzden", "2027-01-01")).toEqual({ startISO: "2026-12-28", endISO: "2027-01-04" });
  });

  it("day and agenda", () => {
    expect(getViewRange("den", "2026-11-17")).toEqual({ startISO: "2026-11-17", endISO: "2026-11-18" });
    expect(getViewRange("agenda", "2026-11-17")).toEqual({ startISO: "2026-11-17", endISO: "2026-12-17" });
  });
});

describe("shiftAnchor", () => {
  it("moves by one period", () => {
    expect(shiftAnchor("tyzden", "2026-11-17", 1)).toBe("2026-11-24");
    expect(shiftAnchor("den", "2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftAnchor("agenda", "2026-11-17", -1)).toBe("2026-10-18");
  });

  it("clamps the day when a month is shorter", () => {
    expect(shiftAnchor("mesiac", "2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftAnchor("mesiac", "2028-03-31", -1)).toBe("2028-02-29");
  });
});

describe("syncWindow", () => {
  it("is one month back to six months ahead", () => {
    expect(syncWindow("2026-11-17")).toEqual({ startISO: "2026-10-17", endISO: "2027-05-17" });
    expect(syncWindow("2026-03-31")).toEqual({ startISO: "2026-02-28", endISO: "2026-09-30" });
  });

  it("isRangeWithin", () => {
    const window = syncWindow("2026-11-17");
    expect(isRangeWithin(getViewRange("tyzden", "2026-11-17"), window)).toBe(true);
    expect(isRangeWithin(getViewRange("mesiac", "2027-05-01"), window)).toBe(false);
  });
});

describe("compact (phone) week", () => {
  it("shows the anchor and the next two days", async () => {
    const { getVisibleRange } = await import("@/lib/calendar/calc/view-range");
    expect(getVisibleRange("tyzden", "2026-11-21", true)).toEqual({ startISO: "2026-11-21", endISO: "2026-11-24" });
    expect(getVisibleRange("tyzden", "2026-11-21", false)).toEqual({ startISO: "2026-11-16", endISO: "2026-11-23" });
    expect(getVisibleRange("mesiac", "2026-11-21", true)).toEqual(getViewRange("mesiac", "2026-11-21"));
  });

  it("moves by three days, across a month end", async () => {
    const { shiftVisibleAnchor } = await import("@/lib/calendar/calc/view-range");
    expect(shiftVisibleAnchor("tyzden", "2026-11-29", 1, true)).toBe("2026-12-02");
    expect(shiftVisibleAnchor("tyzden", "2026-11-29", -1, true)).toBe("2026-11-26");
    expect(shiftVisibleAnchor("tyzden", "2026-11-29", 1, false)).toBe("2026-12-06");
  });
});

import { describe, expect, it } from "vitest";

import { nextOccurrenceAfter, occurrencesBetween } from "@/lib/rrule";

describe("nextOccurrenceAfter", () => {
  it("finds the next monthly occurrence", () => {
    expect(nextOccurrenceAfter("FREQ=MONTHLY;BYMONTHDAY=1", "2026-01-01")).toBe("2026-02-01");
  });

  it("finds the next weekly occurrence", () => {
    // 2026-01-05 is a Monday.
    expect(nextOccurrenceAfter("FREQ=WEEKLY;BYDAY=MO", "2026-01-05")).toBe("2026-01-12");
  });

  it("skips months that don't have the target day-of-month", () => {
    // From Jan 31, the next BYMONTHDAY=31 occurrence skips Feb/Apr (no 31st) and lands on March 31.
    expect(nextOccurrenceAfter("FREQ=MONTHLY;BYMONTHDAY=31", "2026-01-31")).toBe("2026-03-31");
  });

  it("returns null when the rule never produces another occurrence", () => {
    expect(nextOccurrenceAfter("FREQ=MONTHLY;BYMONTHDAY=1;COUNT=1", "2026-01-01")).toBeNull();
  });
});

describe("occurrencesBetween", () => {
  it("includes both the start and end boundaries", () => {
    expect(occurrencesBetween("FREQ=MONTHLY;BYMONTHDAY=1", "2026-01-01", "2026-04-01")).toEqual([
      "2026-01-01",
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
    ]);
  });

  it("returns weekly occurrences across a month", () => {
    expect(occurrencesBetween("FREQ=WEEKLY;BYDAY=MO", "2026-01-05", "2026-01-31")).toEqual([
      "2026-01-05",
      "2026-01-12",
      "2026-01-19",
      "2026-01-26",
    ]);
  });

  it("returns an empty array when start is after any occurrence", () => {
    expect(occurrencesBetween("FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1", "2026-02-01", "2026-12-31")).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import { DEFAULT_RECURRENCE_STATE, defaultRecurrenceStateFor, parseRrule, serializeRrule } from "@/lib/recurrence/picker-state";
import { occurrenceDatesInRange } from "@/lib/rrule";

describe("picker state", () => {
  it("round-trips a weekly rule with several days", () => {
    const rrule = serializeRrule({ ...DEFAULT_RECURRENCE_STATE, byweekday: [0, 2] });
    expect(rrule).toBe("FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE");
    expect(parseRrule(rrule)).toMatchObject({ freq: "WEEKLY", byweekday: [0, 2], end: { type: "never" } });
  });

  it("writes UNTIL as UTC midnight of the end day, which stays inclusive", () => {
    const rrule = serializeRrule({ ...DEFAULT_RECURRENCE_STATE, byweekday: [2], end: { type: "until", dateISO: "2026-12-16" } });
    expect(rrule).toContain("UNTIL=20261216T000000Z");
    expect(parseRrule(rrule)?.end).toEqual({ type: "until", dateISO: "2026-12-16" });
    expect(occurrenceDatesInRange(rrule, "2026-12-02", "2026-12-01", "2027-01-01")).toEqual([
      "2026-12-02",
      "2026-12-09",
      "2026-12-16",
    ]);
  });

  it("round-trips COUNT", () => {
    const rrule = serializeRrule({ ...DEFAULT_RECURRENCE_STATE, freq: "DAILY", end: { type: "count", count: 5 } });
    expect(rrule).toContain("COUNT=5");
    expect(parseRrule(rrule)?.end).toEqual({ type: "count", count: 5 });
  });

  it("keeps an existing UNTIL when the rule is edited (the bug the old picker had)", () => {
    const state = parseRrule("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270131T000000Z")!;
    expect(serializeRrule({ ...state, interval: 2 })).toContain("UNTIL=20270131T000000Z");
  });

  it("reads empty or invalid input as no recurrence", () => {
    expect(parseRrule("")).toBeNull();
    expect(parseRrule("garbage")).toBeNull();
  });
});

describe("defaultRecurrenceStateFor", () => {
  it("anchors the weekday and day of month to the start date", () => {
    // 2026-11-18 is a Wednesday.
    expect(defaultRecurrenceStateFor("2026-11-18")).toMatchObject({ byweekday: [2], bymonthday: 18, bymonth: 11 });
  });

  it("falls back to the plain default without a valid date", () => {
    expect(defaultRecurrenceStateFor(undefined)).toEqual(DEFAULT_RECURRENCE_STATE);
    expect(defaultRecurrenceStateFor("")).toEqual(DEFAULT_RECURRENCE_STATE);
  });
});

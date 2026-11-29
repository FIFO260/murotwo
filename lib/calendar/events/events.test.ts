import { describe, expect, it } from "vitest";

import { dataWindow, getViewRange, isRangeWithin } from "@/lib/calendar/calc/view-range";
import { eventToFormValues, slotToFormValues } from "@/lib/calendar/events/form";
import { rowToOwnEvent, withExdate, type EventRow } from "@/lib/calendar/events/mappers";
import { eventFormSchema, nonexistentTimeWarning, toEventRow, type EventFormValues } from "@/lib/calendar/events/schemas";
import { parseCalendarPrefs } from "@/lib/calendar/prefs/schema";
import { instantToWall } from "@/lib/calendar/time";

const base: EventFormValues = {
  title: "Seminár",
  allDay: false,
  startDate: "2026-11-17",
  startTime: "09:00",
  endDate: "2026-11-17",
  endTime: "10:30",
  location: "",
  note: "",
  color: null,
  tag: "",
  rrule: "",
  checkupId: null,
};

describe("eventFormSchema — check-up appointments (F8)", () => {
  const checkupId = "3f1b8f9e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

  it("refuses a repeating check-up appointment", () => {
    const result = eventFormSchema.safeParse({ ...base, checkupId, rrule: "FREQ=MONTHLY" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ["rrule"], message: "Termín prehliadky sa neopakuje." });
    expect(eventFormSchema.safeParse({ ...base, checkupId }).success).toBe(true);
  });

  it("stores the link and drops any note (no health details)", () => {
    const row = toEventRow(eventFormSchema.parse({ ...base, checkupId, note: "výsledok" }));
    expect(row).toMatchObject({ checkup_id: checkupId, note: null, rrule: null });
    expect(toEventRow(eventFormSchema.parse({ ...base, note: "Bring notes" }))).toMatchObject({ checkup_id: null, note: "Bring notes" });
  });
});

describe("eventFormSchema", () => {
  it("accepts a timed event", () => {
    expect(eventFormSchema.safeParse(base).success).toBe(true);
  });

  it("rejects an end before the start, and an empty title", () => {
    const result = eventFormSchema.safeParse({ ...base, endTime: "08:00" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["endTime"]);
    expect(eventFormSchema.safeParse({ ...base, title: "  " }).success).toBe(false);
  });

  it("lets an overnight event end the next day", () => {
    expect(eventFormSchema.safeParse({ ...base, startTime: "22:00", endDate: "2026-11-18", endTime: "02:00" }).success).toBe(true);
  });

  it("ignores times for all-day events but checks the dates", () => {
    expect(eventFormSchema.safeParse({ ...base, allDay: true, startTime: "", endTime: "" }).success).toBe(true);
    expect(eventFormSchema.safeParse({ ...base, allDay: true, endDate: "2026-11-16" }).success).toBe(false);
  });

  it("validates the rrule and refuses an embedded DTSTART", () => {
    expect(eventFormSchema.safeParse({ ...base, rrule: "FREQ=WEEKLY;BYDAY=MO,WE" }).success).toBe(true);
    expect(eventFormSchema.safeParse({ ...base, rrule: "nonsense" }).success).toBe(false);
    expect(eventFormSchema.safeParse({ ...base, rrule: "DTSTART:20261117T080000Z\nRRULE:FREQ=DAILY" }).success).toBe(false);
  });

  it("only accepts palette colour keys", () => {
    expect(eventFormSchema.safeParse({ ...base, color: "teal" }).success).toBe(true);
    expect(eventFormSchema.safeParse({ ...base, color: "#ff0000" }).success).toBe(false);
  });
});

describe("toEventRow", () => {
  it("converts wall-clock times to instants and blanks to null", () => {
    const row = toEventRow(base);
    expect(row).toMatchObject({ all_day: false, start_date: null, location: null, tag: null, rrule: null });
    expect(row.start_at).toBe("2026-11-17T08:00:00.000Z");
    expect(row.end_at).toBe("2026-11-17T09:30:00.000Z");
  });

  it("turns the inclusive all-day end into the exclusive DB end", () => {
    const row = toEventRow({ ...base, allDay: true, endDate: "2026-11-19" });
    expect(row).toMatchObject({ all_day: true, start_date: "2026-11-17", end_date: "2026-11-20", start_at: null });
  });

  it("uses summer time for a summer date", () => {
    expect(toEventRow({ ...base, startDate: "2026-07-01", endDate: "2026-07-01" }).start_at).toBe("2026-07-01T07:00:00.000Z");
  });
});

describe("form round-trip", () => {
  const row: EventRow = {
    id: "00000000-0000-4000-8000-000000000001",
    user_id: "u",
    checkup_id: null,
    title: "Výlet",
    note: null,
    location: "Tatry",
    all_day: true,
    start_at: null,
    end_at: null,
    start_date: "2026-11-20",
    end_date: "2026-11-23",
    rrule: null,
    exdates: [],
    color: "teal",
    tag: null,
    created_at: "",
    updated_at: "",
  };

  it("all-day: DB → form shows the inclusive last day → back to the same row", () => {
    const values = eventToFormValues(rowToOwnEvent(row));
    expect(values.endDate).toBe("2026-11-22");
    expect(toEventRow(values)).toMatchObject({ start_date: "2026-11-20", end_date: "2026-11-23", color: "teal", location: "Tatry" });
  });

  it("timed: wall-clock survives the round trip", () => {
    const values = eventToFormValues(
      rowToOwnEvent({ ...row, all_day: false, start_date: null, end_date: null, start_at: "2026-11-17T07:15:00.000Z", end_at: "2026-11-17T08:00:00.000Z" }),
    );
    expect([values.startDate, values.startTime, values.endTime]).toEqual(["2026-11-17", "08:15", "09:00"]);
  });

  it("slot defaults: one hour from the clicked slot, wrapping past midnight", () => {
    expect(slotToFormValues({ dateISO: "2026-11-17", minutes: 600 })).toMatchObject({ startTime: "10:00", endTime: "11:00", endDate: "2026-11-17" });
    expect(slotToFormValues({ dateISO: "2026-11-17", minutes: 23 * 60 + 30 })).toMatchObject({ endDate: "2026-11-18", endTime: "00:30" });
    expect(slotToFormValues({ dateISO: "2026-11-17", allDay: true }).allDay).toBe(true);
  });

  it("warns about a time inside the spring-forward gap", () => {
    expect(nonexistentTimeWarning({ ...base, startDate: "2026-03-29", endDate: "2026-03-29", startTime: "02:30", endTime: "04:00" })).not.toBeNull();
    expect(nonexistentTimeWarning(base)).toBeNull();
    expect(instantToWall(toEventRow({ ...base, startDate: "2026-03-29", endDate: "2026-03-29", startTime: "02:30", endTime: "04:00" }).start_at!).minutes).toBe(210);
  });
});

describe("withExdate", () => {
  it("adds once and keeps sorted", () => {
    expect(withExdate(["2026-11-24"], "2026-11-17")).toEqual(["2026-11-17", "2026-11-24"]);
    expect(withExdate(["2026-11-17"], "2026-11-17")).toEqual(["2026-11-17"]);
  });
});

describe("parseCalendarPrefs", () => {
  it("fills defaults and ignores garbage", () => {
    expect(parseCalendarPrefs({ tasksLayer: false })).toEqual({ tasksLayer: false, healthLayer: true, hiddenTags: [], heuristicDedupe: false });
    expect(parseCalendarPrefs(null)).toEqual({ tasksLayer: true, healthLayer: true, hiddenTags: [], heuristicDedupe: false });
    // prefs saved before F8 have no healthLayer → the layer is on
    expect(parseCalendarPrefs({ healthLayer: false }).healthLayer).toBe(false);
    expect(parseCalendarPrefs({ tasksLayer: "yes" })).toEqual({ tasksLayer: true, healthLayer: true, hiddenTags: [], heuristicDedupe: false });
  });
});

describe("dataWindow", () => {
  it("covers every view of the anchor and one period either side", () => {
    const window = dataWindow("2026-11-17");
    expect(window).toEqual({ startISO: "2026-09-28", endISO: "2027-01-11" });
    for (const anchor of ["2026-10-17", "2026-11-17", "2026-12-17"]) {
      expect(isRangeWithin(getViewRange("mesiac", anchor), window)).toBe(true);
    }
    expect(isRangeWithin(getViewRange("agenda", "2026-11-30"), window)).toBe(true);
    expect(isRangeWithin(getViewRange("mesiac", "2027-01-17"), window)).toBe(false);
  });
});

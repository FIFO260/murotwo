import { describe, expect, it } from "vitest";

import { expandEvent, type OwnEventRecord } from "@/lib/calendar/calc/recurrence";
import { getViewRange } from "@/lib/calendar/calc/view-range";
import { instantToWall, wallTimeToInstant } from "@/lib/calendar/time";
import { occurrenceDatesInRange } from "@/lib/rrule";

function timed(overrides: Partial<OwnEventRecord> & { start: [string, string]; end: [string, string] }): OwnEventRecord {
  return {
    id: "e1",
    allDay: false,
    startAt: wallTimeToInstant(...overrides.start),
    endAt: wallTimeToInstant(...overrides.end),
    startDate: null,
    endDate: null,
    rrule: null,
    exdates: [],
    ...overrides,
  };
}

function allDay(overrides: Partial<OwnEventRecord> & { startDate: string; endDate: string }): OwnEventRecord {
  return { id: "a1", allDay: true, startAt: null, endAt: null, rrule: null, exdates: [], ...overrides };
}

const wall = (instant: string | null) => instantToWall(instant!);

describe("occurrenceDatesInRange", () => {
  it("counts COUNT from the series anchor, not the window", () => {
    // 5 weekly occurrences from 2. 11.; the window starts at the 4th.
    expect(occurrenceDatesInRange("FREQ=WEEKLY;COUNT=5", "2026-11-02", "2026-11-23", "2027-01-01")).toEqual([
      "2026-11-23",
      "2026-11-30",
    ]);
  });

  it("keeps INTERVAL parity relative to the anchor", () => {
    expect(occurrenceDatesInRange("FREQ=WEEKLY;INTERVAL=2", "2026-11-02", "2026-11-09", "2026-11-30")).toEqual([
      "2026-11-16",
    ]);
  });

  it("includes the UNTIL day and excludes the exclusive range end", () => {
    expect(
      occurrenceDatesInRange("FREQ=DAILY;UNTIL=20261105T000000Z", "2026-11-01", "2026-11-03", "2026-11-10"),
    ).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(occurrenceDatesInRange("FREQ=DAILY", "2026-11-01", "2026-11-03", "2026-11-05")).toEqual([
      "2026-11-03",
      "2026-11-04",
    ]);
  });

  it("never yields days before the anchor", () => {
    expect(occurrenceDatesInRange("FREQ=DAILY", "2026-11-10", "2026-11-01", "2026-11-12")).toEqual([
      "2026-11-10",
      "2026-11-11",
    ]);
  });
});

describe("expandEvent — single events", () => {
  it("returns a timed event when it overlaps the range", () => {
    const event = timed({ start: ["2026-11-17", "10:00"], end: ["2026-11-17", "11:00"] });
    expect(expandEvent(event, getViewRange("den", "2026-11-17"))).toHaveLength(1);
    expect(expandEvent(event, getViewRange("den", "2026-11-18"))).toHaveLength(0);
  });

  it("treats an end exactly at the range start as not overlapping", () => {
    const event = timed({ start: ["2026-11-16", "23:00"], end: ["2026-11-17", "00:00"] });
    expect(expandEvent(event, getViewRange("den", "2026-11-17"))).toHaveLength(0);
    expect(expandEvent(event, getViewRange("den", "2026-11-16"))).toHaveLength(1);
  });

  it("all-day end date is exclusive", () => {
    const event = allDay({ startDate: "2026-11-17", endDate: "2026-11-19" });
    expect(expandEvent(event, getViewRange("den", "2026-11-18"))).toHaveLength(1);
    expect(expandEvent(event, getViewRange("den", "2026-11-19"))).toHaveLength(0);
  });
});

describe("expandEvent — recurring", () => {
  it("a weekly 08:00 class stays at 08:00 local across spring-forward", () => {
    const event = timed({
      start: ["2026-03-23", "08:00"],
      end: ["2026-03-23", "09:30"],
      rrule: "FREQ=WEEKLY",
    });
    const occurrences = expandEvent(event, { startISO: "2026-03-23", endISO: "2026-04-07" });
    expect(occurrences.map((o) => wall(o.startAt))).toEqual([
      { dateISO: "2026-03-23", minutes: 480 },
      { dateISO: "2026-03-30", minutes: 480 },
      { dateISO: "2026-04-06", minutes: 480 },
    ]);
    // The UTC instant shifts by an hour, the wall clock does not.
    expect(occurrences[0].startAt).toBe("2026-03-23T07:00:00.000Z");
    expect(occurrences[1].startAt).toBe("2026-03-30T06:00:00.000Z");
    expect(occurrences.map((o) => wall(o.endAt).minutes)).toEqual([570, 570, 570]);
  });

  it("and across fall-back", () => {
    const event = timed({ start: ["2026-10-19", "08:00"], end: ["2026-10-19", "09:00"], rrule: "FREQ=WEEKLY" });
    const occurrences = expandEvent(event, getViewRange("tyzden", "2026-10-26"));
    expect(occurrences).toHaveLength(1);
    expect(occurrences[0].startAt).toBe("2026-10-26T07:00:00.000Z");
  });

  it("a daily event on the DST night itself keeps its wall-clock times", () => {
    const event = timed({ start: ["2026-10-24", "01:00"], end: ["2026-10-24", "04:00"], rrule: "FREQ=DAILY;COUNT=3" });
    const [, dstNight] = expandEvent(event, { startISO: "2026-10-24", endISO: "2026-10-27" });
    expect(wall(dstNight.startAt)).toEqual({ dateISO: "2026-10-25", minutes: 60 });
    expect(wall(dstNight.endAt)).toEqual({ dateISO: "2026-10-25", minutes: 240 });
  });

  it("skips exdates", () => {
    const event = timed({
      start: ["2026-11-02", "08:00"],
      end: ["2026-11-02", "09:00"],
      rrule: "FREQ=WEEKLY",
      exdates: ["2026-11-16"],
    });
    const dates = expandEvent(event, { startISO: "2026-11-01", endISO: "2026-12-01" }).map((o) => o.occurrenceDateISO);
    expect(dates).toEqual(["2026-11-02", "2026-11-09", "2026-11-23", "2026-11-30"]);
  });

  it("school timetable: Mon+Wed 08:00–09:30 until the semester ends", () => {
    const event = timed({
      start: ["2026-09-21", "08:00"],
      end: ["2026-09-21", "09:30"],
      rrule: "FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261216T000000Z",
    });
    const lastWeek = expandEvent(event, getViewRange("tyzden", "2026-12-14"));
    expect(lastWeek.map((o) => o.occurrenceDateISO)).toEqual(["2026-12-14", "2026-12-16"]);
    expect(expandEvent(event, getViewRange("tyzden", "2026-12-21"))).toHaveLength(0);
    // Across the October DST change the lesson is still at 08:00.
    const octoberWeek = expandEvent(event, getViewRange("tyzden", "2026-10-26"));
    expect(octoberWeek.map((o) => wall(o.startAt).minutes)).toEqual([480, 480]);
  });

  it("an overnight occurrence that started the day before reaches into the range", () => {
    const event = timed({ start: ["2026-11-02", "22:00"], end: ["2026-11-03", "02:00"], rrule: "FREQ=WEEKLY" });
    const occurrences = expandEvent(event, getViewRange("den", "2026-11-10"));
    expect(occurrences).toHaveLength(1);
    expect(occurrences[0].occurrenceDateISO).toBe("2026-11-09");
    expect(wall(occurrences[0].endAt)).toEqual({ dateISO: "2026-11-10", minutes: 120 });
  });

  it("recurring multi-day all-day event reaches into the range from before", () => {
    const event = allDay({ startDate: "2026-11-06", endDate: "2026-11-09", rrule: "FREQ=WEEKLY" });
    // Fri 13.–Sun 15. (end 16. exclusive): Monday 16. is outside, Sunday 15. inside.
    expect(expandEvent(event, getViewRange("den", "2026-11-16"))).toEqual([]);
    const sunday = expandEvent(event, getViewRange("den", "2026-11-15"));
    expect(sunday).toEqual([
      expect.objectContaining({ occurrenceDateISO: "2026-11-13", startDate: "2026-11-13", endDate: "2026-11-16" }),
    ]);
  });

  it("yearly all-day (birthday) on 29. 2. only in leap years", () => {
    const event = allDay({ startDate: "2028-02-29", endDate: "2028-03-01", rrule: "FREQ=YEARLY" });
    expect(expandEvent(event, { startISO: "2029-01-01", endISO: "2032-12-31" }).map((o) => o.startDate)).toEqual([
      "2032-02-29",
    ]);
  });
});

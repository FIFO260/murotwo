import { describe, expect, it } from "vitest";

import { layoutDayRow, layoutMonthWeek, layoutTimedDay } from "@/lib/calendar/calc/layout";
import { coveredDays, splitIntoDaySegments, type DaySegment, type TimedSpan } from "@/lib/calendar/calc/segments";
import { wallTimeToInstant } from "@/lib/calendar/time";

function timed(id: string, start: [string, string], end: [string, string]): TimedSpan {
  return {
    id,
    title: id,
    allDay: false,
    startAt: wallTimeToInstant(...start),
    endAt: wallTimeToInstant(...end),
    startDate: null,
    endDate: null,
  };
}

function allDay(id: string, startDate: string, endDate: string): TimedSpan {
  return { id, title: id, allDay: true, startAt: null, endAt: null, startDate, endDate };
}

function seg(id: string, startMinutes: number, endMinutes: number): DaySegment {
  return { id, dayISO: "2026-11-17", startMinutes, endMinutes, continuesBefore: false, continuesAfter: false };
}

describe("splitIntoDaySegments", () => {
  it("keeps a same-day event as one segment", () => {
    expect(splitIntoDaySegments(timed("a", ["2026-11-17", "10:00"], ["2026-11-17", "11:30"]))).toEqual([
      { id: "a", dayISO: "2026-11-17", startMinutes: 600, endMinutes: 690, continuesBefore: false, continuesAfter: false },
    ]);
  });

  it("splits across midnight", () => {
    const segments = splitIntoDaySegments(timed("a", ["2026-11-17", "22:00"], ["2026-11-18", "02:00"]));
    expect(segments.map((s) => [s.dayISO, s.startMinutes, s.endMinutes, s.continuesBefore, s.continuesAfter])).toEqual([
      ["2026-11-17", 1320, 1440, false, true],
      ["2026-11-18", 0, 120, true, false],
    ]);
  });

  it("an end at exactly midnight doesn't create an empty next-day segment", () => {
    const segments = splitIntoDaySegments(timed("a", ["2026-11-17", "22:00"], ["2026-11-18", "00:00"]));
    expect(segments).toHaveLength(1);
    expect(segments[0].endMinutes).toBe(1440);
  });

  it("uses wall-clock minutes on the fall-back night", () => {
    const [segment] = splitIntoDaySegments(timed("a", ["2026-10-25", "01:00"], ["2026-10-25", "04:00"]));
    expect([segment.startMinutes, segment.endMinutes]).toEqual([60, 240]);
  });

  it("clips to a range and skips all-day items", () => {
    const item = timed("a", ["2026-11-16", "20:00"], ["2026-11-19", "08:00"]);
    expect(splitIntoDaySegments(item, { startISO: "2026-11-17", endISO: "2026-11-18" }).map((s) => s.dayISO)).toEqual([
      "2026-11-17",
    ]);
    expect(splitIntoDaySegments(allDay("b", "2026-11-17", "2026-11-18"))).toEqual([]);
  });

  it("coveredDays", () => {
    expect(coveredDays(allDay("b", "2026-11-17", "2026-11-20"))).toEqual(["2026-11-17", "2026-11-19"]);
    expect(coveredDays(timed("a", ["2026-11-17", "22:00"], ["2026-11-18", "00:00"]))).toEqual([
      "2026-11-17",
      "2026-11-17",
    ]);
  });
});

describe("layoutTimedDay", () => {
  const geometry = (result: ReturnType<typeof layoutTimedDay>) =>
    Object.fromEntries(result.map((s) => [s.id, [round(s.left), round(s.width)]]));
  const round = (value: number) => Math.round(value * 100) / 100;

  it("non-overlapping items each get the full width", () => {
    expect(geometry(layoutTimedDay([seg("a", 480, 540), seg("b", 600, 660)]))).toEqual({ a: [0, 1], b: [0, 1] });
  });

  it("touching items are not an overlap", () => {
    expect(geometry(layoutTimedDay([seg("a", 480, 540), seg("b", 540, 600)]))).toEqual({ a: [0, 1], b: [0, 1] });
  });

  it("a later-starting overlap is stacked: indented, full remaining width, drawn on top", () => {
    // Matematika 8:00–9:30, Konzultácia 9:00–9:45 — the case from the A7 review.
    const result = layoutTimedDay([seg("matika", 480, 570), seg("konzultacia", 540, 585)]);
    expect(geometry(result)).toEqual({ matika: [0, 1], konzultacia: [0.14, 0.86] });
    const z = Object.fromEntries(result.map((s) => [s.id, s.z]));
    expect(z.konzultacia).toBeGreaterThan(z.matika);
    expect(result.map((s) => s.overlapsBelow)).toEqual([false, true]);
  });

  it("starts closer than 30 minutes share columns instead", () => {
    expect(geometry(layoutTimedDay([seg("a", 480, 600), seg("b", 500, 620), seg("c", 505, 530)]))).toEqual({
      a: [0, 0.33],
      b: [0.33, 0.33],
      c: [0.67, 0.33],
    });
  });

  it("stacks deeper for each running layer, but never past half the column", () => {
    const result = layoutTimedDay([
      seg("a", 480, 720),
      seg("b", 540, 720),
      seg("c", 600, 720),
      seg("d", 630, 720),
      seg("e", 660, 720),
    ]);
    expect(geometry(result)).toEqual({ a: [0, 1], b: [0.14, 0.86], c: [0.28, 0.72], d: [0.42, 0.58], e: [0.5, 0.5] });
  });

  it("a stack resets once the earlier items have ended", () => {
    expect(geometry(layoutTimedDay([seg("a", 480, 540), seg("b", 510, 600), seg("c", 570, 630)]))).toEqual({
      a: [0, 1],
      b: [0.14, 0.86],
      c: [0.28, 0.72],
    });
    expect(geometry(layoutTimedDay([seg("a", 480, 540), seg("b", 600, 660)]))).toEqual({ a: [0, 1], b: [0, 1] });
  });

  it("very short items are laid out at their drawn height", () => {
    // 8:00–8:05 is drawn 20 minutes tall, so 8:15 still overlaps it visually.
    expect(geometry(layoutTimedDay([seg("a", 480, 485), seg("b", 495, 500)]))).toEqual({ a: [0, 0.5], b: [0.5, 0.5] });
  });

  describe("columns mode", () => {
    const columns = (segments: DaySegment[]) => geometry(layoutTimedDay(segments, 20, "columns"));

    it("puts a later-starting overlap side by side instead of over it", () => {
      // Seminár 10:00–11:30 under Konzultácia 10:30 — the A17 critique case.
      const result = layoutTimedDay([seg("seminar", 600, 690), seg("konzultacia", 630, 690)], 20, "columns");
      expect(geometry(result)).toEqual({ seminar: [0, 0.5], konzultacia: [0.5, 0.5] });
      expect(result.every((s) => !s.overlapsBelow)).toBe(true);
    });

    it("non-overlapping items keep the full width", () => {
      expect(columns([seg("a", 480, 540), seg("b", 540, 600)])).toEqual({ a: [0, 1], b: [0, 1] });
    });

    it("reuses a freed column and widens into columns free for the item's whole span", () => {
      // a 8–12 runs alongside b 8–9 then c 9–10; d 10:30–11 widens over b's column.
      expect(columns([seg("a", 480, 720), seg("b", 480, 540), seg("c", 540, 600), seg("d", 630, 660)])).toEqual({
        a: [0, 0.5],
        b: [0.5, 0.5],
        c: [0.5, 0.5],
        d: [0.5, 0.5],
      });
      expect(columns([seg("a", 480, 600), seg("b", 480, 540), seg("c", 480, 540), seg("d", 540, 600)])).toEqual({
        a: [0, 0.33],
        b: [0.33, 0.33],
        c: [0.67, 0.33],
        d: [0.33, 0.67],
      });
    });
  });
});

describe("layoutMonthWeek", () => {
  const week = "2026-11-16";

  it("places a multi-day bar across the weekend and clips it to the week", () => {
    const layout = layoutMonthWeek([allDay("trip", "2026-11-20", "2026-11-25")], week, 3);
    expect(layout.bars).toEqual([
      { id: "trip", row: 0, startCol: 4, span: 3, continuesBefore: false, continuesAfter: true },
    ]);
    const next = layoutMonthWeek([allDay("trip", "2026-11-20", "2026-11-25")], "2026-11-23", 3);
    expect(next.bars[0]).toMatchObject({ startCol: 0, span: 2, continuesBefore: true, continuesAfter: false });
  });

  it("puts longer items first, then all-day before timed, then by time", () => {
    const layout = layoutMonthWeek(
      [
        timed("late", ["2026-11-17", "18:00"], ["2026-11-17", "19:00"]),
        timed("early", ["2026-11-17", "08:00"], ["2026-11-17", "09:00"]),
        allDay("holiday", "2026-11-17", "2026-11-18"),
        allDay("long", "2026-11-16", "2026-11-19"),
      ],
      week,
      5,
    );
    const rows = Object.fromEntries(layout.bars.map((bar) => [bar.id, bar.row]));
    expect(rows).toEqual({ long: 0, holiday: 1, early: 2, late: 3 });
  });

  it("reserves the last row for '+N' when a day overflows", () => {
    const items = ["a", "b", "c", "d"].map((id, index) =>
      timed(id, ["2026-11-18", `0${index + 1}:00`], ["2026-11-18", `0${index + 1}:30`]),
    );
    const layout = layoutMonthWeek(items, week, 3);
    expect(layout.bars.map((bar) => bar.id)).toEqual(["a", "b"]);
    expect(layout.hiddenByDay).toEqual([0, 0, 2, 0, 0, 0, 0]);
  });

  it("exactly maxRows items fit without a '+N'", () => {
    const items = ["a", "b", "c"].map((id) => allDay(id, "2026-11-18", "2026-11-19"));
    const layout = layoutMonthWeek(items, week, 3);
    expect(layout.bars).toHaveLength(3);
    expect(layout.hiddenByDay.every((count) => count === 0)).toBe(true);
  });

  it("ignores items outside the week", () => {
    expect(layoutMonthWeek([allDay("x", "2026-11-23", "2026-11-24")], week, 3).bars).toEqual([]);
  });
});

describe("layoutDayRow", () => {
  it("draws a Fri–Sun trip as one continuous bar in a 7-day week row", () => {
    const layout = layoutDayRow([allDay("trip", "2026-11-20", "2026-11-23")], "2026-11-16", 7, 3);
    expect(layout.bars).toEqual([
      { id: "trip", row: 0, startCol: 4, span: 3, continuesBefore: false, continuesAfter: false },
    ]);
  });

  it("clips to a 3-day phone window", () => {
    const layout = layoutDayRow([allDay("trip", "2026-11-20", "2026-11-23")], "2026-11-21", 3, 3);
    expect(layout.bars).toEqual([
      { id: "trip", row: 0, startCol: 0, span: 2, continuesBefore: true, continuesAfter: false },
    ]);
    expect(layout.hiddenByDay).toHaveLength(3);
  });

  it("works for a single day", () => {
    const layout = layoutDayRow([allDay("trip", "2026-11-20", "2026-11-23")], "2026-11-21", 1, 3);
    expect(layout.bars[0]).toMatchObject({ startCol: 0, span: 1, continuesBefore: true, continuesAfter: true });
  });
});

import { describe, expect, it } from "vitest";

import { fromOwnOccurrence, fromTask } from "@/lib/calendar/calc/items";
import { EVENT_COLORS, DEFAULT_OWN_EVENT_COLOR } from "@/lib/calendar/colors";
import { instantToWall } from "@/lib/calendar/time";

describe("fromTask", () => {
  const base = { id: "t1", title: "Odovzdať", status: "todo", parent_id: null };

  it("a task without a due time is an all-day item", () => {
    expect(fromTask({ ...base, due_date: "2026-11-17", due_time: null })).toMatchObject({
      id: "task:t1",
      kind: "task",
      allDay: true,
      startDate: "2026-11-17",
      endDate: "2026-11-18",
      taskDone: false,
    });
  });

  it("a task with a due time is a 30-minute marker in local time", () => {
    const item = fromTask({ ...base, due_date: "2026-11-17", due_time: "14:30:00", status: "done" })!;
    expect(item.allDay).toBe(false);
    expect(instantToWall(item.startAt!)).toEqual({ dateISO: "2026-11-17", minutes: 870 });
    expect(instantToWall(item.endAt!)).toEqual({ dateISO: "2026-11-17", minutes: 900 });
    expect(item.taskDone).toBe(true);
  });

  it("skips undated tasks and subtasks", () => {
    expect(fromTask({ ...base, due_date: null, due_time: null })).toBeNull();
    expect(fromTask({ ...base, parent_id: "p", due_date: "2026-11-17", due_time: null })).toBeNull();
  });
});

describe("fromOwnOccurrence", () => {
  const occurrence = {
    eventId: "e1",
    occurrenceDateISO: "2026-11-17",
    allDay: true,
    startAt: null,
    endAt: null,
    startDate: "2026-11-17",
    endDate: "2026-11-18",
  };
  const details = { title: "Výlet", color: "green", tag: null, location: null, note: null, rrule: null, checkupId: null };

  it("gives each occurrence a unique id and resolves the colour key", () => {
    const item = fromOwnOccurrence(details, occurrence);
    expect(item.id).toBe("own:e1:2026-11-17");
    expect(item.color).toBe(EVENT_COLORS.green.hex);
    expect(item.isRecurring).toBe(false);
  });

  it("falls back to the default colour for no/unknown colour", () => {
    expect(fromOwnOccurrence({ ...details, color: null }, occurrence).color).toBe(DEFAULT_OWN_EVENT_COLOR);
    expect(fromOwnOccurrence({ ...details, color: "#123456" }, occurrence).color).toBe(DEFAULT_OWN_EVENT_COLOR);
  });
});

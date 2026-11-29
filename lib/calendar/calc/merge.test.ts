import { describe, expect, it } from "vitest";

import { fromExternal, fromOwnOccurrence, fromTask, type CalendarItem } from "@/lib/calendar/calc/items";
import { DEFAULT_CALENDAR_LAYERS, dedupeItems, mergeCalendarItems } from "@/lib/calendar/calc/merge";
import { wallTimeToInstant } from "@/lib/calendar/time";

function external(
  id: string,
  calendarId: string,
  options: { title?: string; uid?: string | null; start?: string; end?: string } = {},
): CalendarItem {
  return fromExternal(
    {
      id,
      title: options.title ?? "Porada",
      location: null,
      url: null,
      ical_uid: options.uid ?? null,
      all_day: false,
      start_at: wallTimeToInstant("2026-11-17", options.start ?? "10:00"),
      end_at: wallTimeToInstant("2026-11-17", options.end ?? "11:00"),
      start_date: null,
      end_date: null,
    },
    { id: calendarId, name: calendarId, color: "#fff" },
  );
}

function own(eventId: string, title: string, tag: string | null, start = "10:00", checkupId: string | null = null): CalendarItem {
  return fromOwnOccurrence(
    { title, color: null, tag, location: null, note: null, rrule: null, checkupId },
    {
      eventId,
      occurrenceDateISO: "2026-11-17",
      allDay: false,
      startAt: wallTimeToInstant("2026-11-17", start),
      endAt: wallTimeToInstant("2026-11-17", "11:00"),
      startDate: null,
      endDate: null,
    },
  );
}

const ids = (items: CalendarItem[]) => items.map((item) => item.id);

describe("dedupeItems — exact ical_uid", () => {
  it("keeps one copy of the same invitation in two calendars", () => {
    const items = [external("a", "google-work", { uid: "u1" }), external("b", "google-personal", { uid: "u1" })];
    expect(ids(dedupeItems(items, false))).toEqual(["ext:a"]);
  });

  it("and across providers (Google + iCloud)", () => {
    const items = [external("a", "google", { uid: "u1" }), external("b", "icloud", { uid: "u1" })];
    expect(ids(dedupeItems(items, false))).toEqual(["ext:a"]);
  });

  it("keeps different occurrences of the same recurring uid", () => {
    const items = [external("a", "g", { uid: "u1", start: "10:00" }), external("b", "g", { uid: "u1", start: "12:00", end: "13:00" })];
    expect(dedupeItems(items, false)).toHaveLength(2);
  });

  it("does not use the title heuristic by default", () => {
    const items = [external("a", "google"), external("b", "icloud")];
    expect(dedupeItems(items, false)).toHaveLength(2);
  });
});

describe("dedupeItems — heuristic (opt-in)", () => {
  it("merges same title+start+end across different sources, case and spaces ignored", () => {
    const items = [external("a", "google", { title: "Porada  tímu" }), external("b", "icloud", { title: "porada tímu" })];
    expect(ids(dedupeItems(items, true))).toEqual(["ext:a"]);
  });

  it("never merges two identical entries within one calendar", () => {
    const items = [external("a", "google"), external("b", "google")];
    expect(dedupeItems(items, true)).toHaveLength(2);
  });

  it("prefers the own event over an external copy", () => {
    const items = [own("e1", "Porada", null), external("a", "google")];
    expect(ids(dedupeItems(items, true))).toEqual(["own:e1:2026-11-17"]);
  });

  it("different end means different event", () => {
    const items = [external("a", "google"), external("b", "icloud", { end: "12:00" })];
    expect(dedupeItems(items, true)).toHaveLength(2);
  });
});

describe("mergeCalendarItems", () => {
  const task = fromTask({ id: "t1", title: "Úloha", status: "todo", parent_id: null, due_date: "2026-11-17", due_time: null })!;

  it("hides tags and the task layer, then sorts all-day first, then by time", () => {
    const sources = {
      own: [own("e1", "Matematika", "Rozvrh", "08:00"), own("e2", "Obed", null, "12:00")],
      external: [external("a", "google", { start: "09:00", end: "09:30" })],
      tasks: [task],
    };
    expect(ids(mergeCalendarItems(sources, DEFAULT_CALENDAR_LAYERS))).toEqual([
      "task:t1",
      "own:e1:2026-11-17",
      "ext:a",
      "own:e2:2026-11-17",
    ]);
    expect(
      ids(mergeCalendarItems(sources, { ...DEFAULT_CALENDAR_LAYERS, tasksLayer: false, hiddenTags: ["Rozvrh"] })),
    ).toEqual(["ext:a", "own:e2:2026-11-17"]);
    expect(ids(mergeCalendarItems(sources, { ...DEFAULT_CALENDAR_LAYERS, hiddenTags: [""] }))).toContain(
      "own:e1:2026-11-17",
    );
    expect(ids(mergeCalendarItems(sources, { ...DEFAULT_CALENDAR_LAYERS, hiddenTags: [""] }))).not.toContain(
      "own:e2:2026-11-17",
    );
  });
});

describe("mergeCalendarItems — Zdravie layer (F8)", () => {
  const layers = { tasksLayer: true, healthLayer: true, hiddenTags: [], heuristicDedupe: false };
  const plain = own("e1", "Beh", null);
  const dentist = own("e2", "Zubár", null, "12:00", "c1");

  it("puts check-up appointments in their own teal layer", () => {
    expect(dentist).toMatchObject({ sourceId: "health", sourceLabel: "Zdravie", color: "#12a594", checkupId: "c1" });
    expect(plain).toMatchObject({ sourceId: "own", checkupId: null });
  });

  it("hides only the appointments when the layer is off", () => {
    const merge = (healthLayer: boolean) =>
      ids(mergeCalendarItems({ own: [plain, dentist], external: [], tasks: [] }, { ...layers, healthLayer }));
    expect(merge(true)).toEqual(["own:e1:2026-11-17", "own:e2:2026-11-17"]);
    expect(merge(false)).toEqual(["own:e1:2026-11-17"]);
  });

  it("still respects a hidden tag on an appointment", () => {
    const tagged = own("e3", "Zubár", "Rodina", "12:00", "c1");
    expect(
      mergeCalendarItems({ own: [tagged], external: [], tasks: [] }, { ...layers, hiddenTags: ["Rodina"] }),
    ).toHaveLength(0);
  });
});

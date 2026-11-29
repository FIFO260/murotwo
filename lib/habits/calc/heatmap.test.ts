import { describe, expect, it } from "vitest";

import { buildYearHeatmap } from "@/lib/habits/calc/heatmap";

const TODAY = "2026-11-12";

describe("buildYearHeatmap", () => {
  it("returns 371 days (53x7), oldest first, ending at today", () => {
    const days = buildYearHeatmap({ type: "daily" }, null, [], "2025-01-01T00:00:00Z", TODAY);
    expect(days).toHaveLength(371);
    expect(days[0]?.date).toBe("2025-11-07"); // today - 370 days
    expect(days[days.length - 1]?.date).toBe(TODAY);
  });

  it("marks count and satisfied for a logged day", () => {
    const logs = [{ date: TODAY, count: 2 }];
    const days = buildYearHeatmap({ type: "daily" }, null, logs, "2025-01-01T00:00:00Z", TODAY);
    const todayCell = days.find((d) => d.date === TODAY);
    expect(todayCell).toMatchObject({ count: 2, satisfied: true });
  });

  it("marks days before the habit's start as beforeStart, using habitStartDateISO not raw created_at", () => {
    // Habit "created" today, but backfilled with a log 10 days earlier —
    // that day must NOT be beforeStart, even though it predates created_at.
    const backfillDate = "2026-11-02";
    const logs = [
      { date: backfillDate, count: 1 },
      { date: TODAY, count: 1 },
    ];
    const createdAtISO = `${TODAY}T10:00:00Z`;
    const days = buildYearHeatmap({ type: "daily" }, null, logs, createdAtISO, TODAY);

    const backfillCell = days.find((d) => d.date === backfillDate);
    expect(backfillCell).toMatchObject({ beforeStart: false, count: 1, satisfied: true });

    const dayBeforeBackfill = days.find((d) => d.date === "2026-11-01");
    expect(dayBeforeBackfill).toMatchObject({ beforeStart: true });

    const todayCell = days.find((d) => d.date === TODAY);
    expect(todayCell).toMatchObject({ beforeStart: false });
  });

  it("flags unscheduled days for specific_weekdays without marking them unsatisfied as a false negative", () => {
    const frequency = { type: "specific_weekdays" as const, weekdays: [4] }; // Thursday only; TODAY is a Thursday
    const days = buildYearHeatmap(frequency, null, [], "2025-01-01T00:00:00Z", TODAY);
    const wednesday = days.find((d) => d.date === "2026-11-11");
    const thursday = days.find((d) => d.date === TODAY);
    expect(wednesday?.scheduled).toBe(false);
    expect(thursday?.scheduled).toBe(true);
  });
});

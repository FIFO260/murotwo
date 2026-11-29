import { describe, expect, it } from "vitest";

import { adherencePercent, adherenceWindowStartISO } from "@/lib/habits/calc/adherence";

// Same Monday-start week fixture as the other habits/calc test files:
// 2026-11-09 (Mon) .. 2026-11-15 (Sun).
const MON = "2026-11-09";
const FRI = "2026-11-13";
const SAT = "2026-11-14";
const TODAY = "2026-11-12";

describe("adherencePercent — daily", () => {
  const frequency = { type: "daily" as const };

  it("is satisfied days divided by total days in the window", () => {
    const logs = [
      { date: MON, count: 1 },
      { date: "2026-11-11", count: 1 },
    ];
    // MON..FRI = 5 days, 2 satisfied -> 40%.
    expect(adherencePercent(frequency, null, logs, MON, FRI)).toBe(40);
  });

  it("is 100% for a fully satisfied window", () => {
    const logs = [MON, "2026-11-10", "2026-11-11", "2026-11-12", FRI].map((date) => ({ date, count: 1 }));
    expect(adherencePercent(frequency, null, logs, MON, FRI)).toBe(100);
  });
});

describe("adherencePercent — specific_weekdays", () => {
  it("counts only scheduled days in both numerator and denominator", () => {
    const frequency = { type: "specific_weekdays" as const, weekdays: [1, 3, 5] }; // Mon/Wed/Fri
    const logs = [
      { date: MON, count: 1 },
      { date: "2026-11-11", count: 1 }, // Wed, satisfied
      // FRI has no log — 2/3 scheduled days satisfied.
    ];
    expect(adherencePercent(frequency, null, logs, MON, FRI)).toBe(67); // round(2/3 * 100)
  });

  it("is vacuously 100% when the window has no scheduled days at all", () => {
    const frequency = { type: "specific_weekdays" as const, weekdays: [6] }; // Saturday only
    expect(adherencePercent(frequency, null, [], MON, FRI)).toBe(100); // Mon..Fri has no Saturday
  });
});

describe("adherencePercent — times_per_week", () => {
  it("works over a window not aligned to whole weeks (e.g. a 30-day-style window)", () => {
    const frequency = { type: "times_per_week" as const, timesPerWeek: 3 };
    // 10-day window, 4 satisfied days -> actual rate 0.4 vs target rate 3/7.
    const logs = ["2026-11-01", "2026-11-03", "2026-11-05", "2026-11-07"].map((date) => ({ date, count: 1 }));
    expect(adherencePercent(frequency, null, logs, "2026-11-01", "2026-11-10")).toBe(93);
  });

  it("caps at 100% when the actual rate exceeds the target rate", () => {
    const frequency = { type: "times_per_week" as const, timesPerWeek: 1 };
    const logs = [MON, "2026-11-10", "2026-11-11", "2026-11-12", FRI].map((date) => ({ date, count: 1 }));
    expect(adherencePercent(frequency, null, logs, MON, FRI)).toBe(100);
  });
});

describe("adherenceWindowStartISO", () => {
  it("defaults to a trailing 30-day window when the habit predates it", () => {
    expect(adherenceWindowStartISO("2026-01-01", TODAY)).toBe("2026-10-14");
  });

  it("floors the window at the habit's own start when it is more recent", () => {
    expect(adherenceWindowStartISO("2026-11-08", TODAY)).toBe("2026-11-08");
  });

  it("supports a custom window size", () => {
    expect(adherenceWindowStartISO("2026-01-01", TODAY, 7)).toBe("2026-11-06");
    expect(adherenceWindowStartISO(SAT, TODAY, 7)).toBe(SAT);
  });
});

import { describe, expect, it } from "vitest";

import { currentStreak, longestStreak } from "@/lib/habits/calc/streak";

// Same Monday-start week fixture as lib/tasks/calc/buckets.test.ts and
// lib/habits/calc/frequency.test.ts: 2026-11-09 (Mon) .. 2026-11-15 (Sun).
const MON = "2026-11-09";
const TUE = "2026-11-10";
const WED = "2026-11-11";
const THU = "2026-11-12";
const FRI = "2026-11-13";

describe("currentStreak — daily", () => {
  const frequency = { type: "daily" as const };

  it("is 0 with no history at all", () => {
    expect(currentStreak(frequency, null, [], THU)).toBe(0);
  });

  it("counts consecutive satisfied days backward from today", () => {
    const logs = [
      { date: THU, count: 1 },
      { date: WED, count: 1 },
      { date: TUE, count: 0 }, // no real log for Tuesday, breaks it
    ];
    expect(currentStreak(frequency, null, logs, THU)).toBe(2);
  });

  it("today being unsatisfied yet (pending) does not break the streak", () => {
    const logs = [
      { date: WED, count: 1 },
      { date: TUE, count: 1 },
      // THU has no log — today is still "open", not yet checked in.
    ];
    expect(currentStreak(frequency, null, logs, THU)).toBe(2);
  });

  it("yesterday being unsatisfied (a closed day) does break the streak", () => {
    const logs = [{ date: TUE, count: 1 }];
    // WED has no log and is in the past relative to THU — breaks there.
    expect(currentStreak(frequency, null, logs, THU)).toBe(0);
  });

  it("respects a numeric target, not just presence of a log", () => {
    const logs = [{ date: THU, count: 5 }];
    expect(currentStreak(frequency, 8, logs, THU)).toBe(0); // pending, under target — not satisfied, not broken (today)
    expect(currentStreak(frequency, 5, logs, THU)).toBe(1);
  });
});

describe("currentStreak — specific_weekdays", () => {
  const frequency = { type: "specific_weekdays" as const, weekdays: [1, 3, 5] }; // Mon/Wed/Fri

  it("skips unscheduled days transparently — they neither break nor extend the streak", () => {
    const logs = [
      { date: WED, count: 1 },
      { date: MON, count: 1 },
      // FRI of the previous week has no log, and is the next *scheduled*
      // day walking backward past MON — that's where it should break.
    ];
    // Today is THU (unscheduled) — walk: THU skip, WED counts (1), TUE
    // skip, MON counts (2), SUN skip, SAT skip, previous FRI (scheduled,
    // no log) breaks.
    expect(currentStreak(frequency, null, logs, THU)).toBe(2);
  });
});

describe("currentStreak — times_per_week", () => {
  const frequency = { type: "times_per_week" as const, timesPerWeek: 2 };

  it("a not-yet-met current week does not break the streak", () => {
    const logs = [
      { date: MON, count: 1 }, // only 1/2 this week so far
      { date: "2026-11-02", count: 1 },
      { date: "2026-11-03", count: 1 }, // previous week met (2/2)
    ];
    expect(currentStreak(frequency, null, logs, THU)).toBe(1);
  });

  it("an already-met current week counts as an extension, same as a closed week", () => {
    const logs = [
      { date: MON, count: 1 },
      { date: TUE, count: 1 }, // this week already met (2/2)
      { date: "2026-11-02", count: 1 },
      { date: "2026-11-03", count: 1 }, // previous week met (2/2)
    ];
    expect(currentStreak(frequency, null, logs, THU)).toBe(2);
  });

  it("breaks at the first past week that failed to meet the target", () => {
    const logs = [
      { date: MON, count: 1 },
      { date: TUE, count: 1 }, // this week met
      { date: "2026-11-02", count: 1 }, // previous week only 1/2 — breaks here
    ];
    expect(currentStreak(frequency, null, logs, THU)).toBe(1);
  });
});

describe("longestStreak", () => {
  it("scans from habitStartDateISO, not raw created_at — a backfilled run before creation must not be lost", () => {
    const frequency = { type: "daily" as const };
    // Habit "created" today (THU), but the owner backfills two days of history
    // right before it, forming a 3-day run (TUE, WED, THU) that a scan
    // bounded by raw created_at (= THU) would see as length 1.
    const logs = [
      { date: TUE, count: 1 },
      { date: WED, count: 1 },
      { date: THU, count: 1 },
    ];
    const createdAtISO = `${THU}T10:00:00Z`;
    expect(longestStreak(frequency, null, logs, createdAtISO, THU)).toBe(3);
  });

  it("finds the longest of several runs, not just the most recent one", () => {
    const frequency = { type: "daily" as const };
    const logs = [
      { date: "2026-11-01", count: 1 },
      { date: "2026-11-02", count: 1 },
      { date: "2026-11-03", count: 1 },
      { date: "2026-11-04", count: 1 },
      // gap on 11-05
      { date: "2026-11-06", count: 1 },
      { date: "2026-11-07", count: 1 },
    ];
    const createdAtISO = "2026-11-01T10:00:00Z";
    expect(longestStreak(frequency, null, logs, createdAtISO, FRI)).toBe(4);
  });

  it("works for times_per_week, scanning weeks forward from the habit's start", () => {
    const frequency = { type: "times_per_week" as const, timesPerWeek: 2 };
    const logs = [
      { date: "2026-11-02", count: 1 },
      { date: "2026-11-03", count: 1 }, // week of 11-02 met (2/2)
      { date: MON, count: 1 },
      { date: TUE, count: 1 }, // week of 11-09 met (2/2)
      // week of 11-16 has no logs — not met, resets the run after it
    ];
    const createdAtISO = "2026-11-02T10:00:00Z";
    expect(longestStreak(frequency, null, logs, createdAtISO, "2026-11-20")).toBe(2);
  });
});

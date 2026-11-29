import { describe, expect, it } from "vitest";

import {
  describeFrequencySk,
  effectiveDailyTarget,
  habitStartDateISO,
  isDaySatisfied,
  isHabitRelevantToday,
  isScheduledDay,
  toHabitFrequency,
} from "@/lib/habits/calc/frequency";

// 2026-11-12 is a Thursday (ISO day 4) — same week fixture as lib/tasks/calc/buckets.test.ts:
// Monday-start week runs 2026-11-09 (Mon) .. 2026-11-15 (Sun).
const MONDAY = "2026-11-09";
const THURSDAY = "2026-11-12";
const SATURDAY = "2026-11-14";
const SUNDAY = "2026-11-15";
const PREVIOUS_SUNDAY = "2026-11-08";

describe("isScheduledDay", () => {
  it("is always true for daily and times_per_week — they have no fixed days", () => {
    expect(isScheduledDay({ type: "daily" }, THURSDAY)).toBe(true);
    expect(isScheduledDay({ type: "times_per_week", timesPerWeek: 3 }, THURSDAY)).toBe(true);
  });

  it("checks specific_weekdays against the ISO day of week", () => {
    expect(isScheduledDay({ type: "specific_weekdays", weekdays: [4] }, THURSDAY)).toBe(true);
    expect(isScheduledDay({ type: "specific_weekdays", weekdays: [1, 3] }, THURSDAY)).toBe(false);
  });
});

describe("effectiveDailyTarget", () => {
  it("defaults a null target to 1 — a boolean habit needs just one check-in", () => {
    expect(effectiveDailyTarget(null)).toBe(1);
  });

  it("passes a numeric target through unchanged", () => {
    expect(effectiveDailyTarget(8)).toBe(8);
  });
});

describe("isDaySatisfied", () => {
  it("is satisfied once count reaches target", () => {
    expect(isDaySatisfied(3, { date: THURSDAY, count: 3 })).toBe(true);
    expect(isDaySatisfied(3, { date: THURSDAY, count: 4 })).toBe(true);
  });

  it("is unsatisfied below target or with no log at all", () => {
    expect(isDaySatisfied(3, { date: THURSDAY, count: 2 })).toBe(false);
    expect(isDaySatisfied(3, undefined)).toBe(false);
  });
});

describe("habitStartDateISO", () => {
  it("falls back to the created-at date when there are no logs", () => {
    expect(habitStartDateISO("2026-11-12T10:00:00Z", [])).toBe("2026-11-12");
  });

  it("uses a backfilled log earlier than created_at — this is the whole point: backfill must not be ignored", () => {
    const logs = [{ date: "2026-11-02", count: 1 }];
    expect(habitStartDateISO("2026-11-12T10:00:00Z", logs)).toBe("2026-11-02");
  });

  it("does not let a later log push the start date forward past created_at", () => {
    const logs = [{ date: "2026-11-20", count: 1 }];
    expect(habitStartDateISO("2026-11-12T10:00:00Z", logs)).toBe("2026-11-12");
  });

  it("resolves created_at's calendar day in Europe/Bratislava, not a naive UTC slice", () => {
    // 23:30 UTC on 2026-06-14 is already 2026-06-15 in Europe/Bratislava (CEST).
    expect(habitStartDateISO("2026-06-14T23:30:00Z", [])).toBe("2026-06-15");
  });
});

describe("toHabitFrequency", () => {
  it("maps each frequency_type to its typed shape", () => {
    expect(toHabitFrequency({ frequency_type: "daily", frequency_times_per_week: null, frequency_weekdays: null })).toEqual({
      type: "daily",
    });
    expect(
      toHabitFrequency({ frequency_type: "times_per_week", frequency_times_per_week: 3, frequency_weekdays: null }),
    ).toEqual({ type: "times_per_week", timesPerWeek: 3 });
    expect(
      toHabitFrequency({
        frequency_type: "specific_weekdays",
        frequency_times_per_week: null,
        frequency_weekdays: [1, 3, 5],
      }),
    ).toEqual({ type: "specific_weekdays", weekdays: [1, 3, 5] });
  });
});

describe("describeFrequencySk", () => {
  it("describes daily and times_per_week", () => {
    expect(describeFrequencySk({ type: "daily" })).toBe("Denne");
    expect(describeFrequencySk({ type: "times_per_week", timesPerWeek: 3 })).toBe("3× týždenne");
  });

  it("describes specific_weekdays as sorted abbreviations, regardless of input order", () => {
    expect(describeFrequencySk({ type: "specific_weekdays", weekdays: [5, 1, 3] })).toBe("Po, St, Pi");
  });
});

describe("isHabitRelevantToday", () => {
  it("is always true for daily, regardless of logs", () => {
    expect(isHabitRelevantToday({ type: "daily" }, null, [], THURSDAY)).toBe(true);
  });

  it("matches isScheduledDay for specific_weekdays", () => {
    const frequency = { type: "specific_weekdays" as const, weekdays: [4] };
    expect(isHabitRelevantToday(frequency, null, [], THURSDAY)).toBe(true);
    expect(isHabitRelevantToday(frequency, null, [], SATURDAY)).toBe(false);
  });

  describe("times_per_week", () => {
    const frequency = { type: "times_per_week" as const, timesPerWeek: 2 };

    it("stays relevant while this week's target is not yet met", () => {
      const logs = [{ date: MONDAY, count: 1 }];
      expect(isHabitRelevantToday(frequency, null, logs, THURSDAY)).toBe(true);
    });

    it("drops out once this week's target is met, for the rest of that week", () => {
      const logs = [
        { date: MONDAY, count: 1 },
        { date: THURSDAY, count: 1 },
      ];
      expect(isHabitRelevantToday(frequency, null, logs, THURSDAY)).toBe(false);
      expect(isHabitRelevantToday(frequency, null, logs, SATURDAY)).toBe(false);
    });

    it("counts a countable habit's log only once it reaches the daily target", () => {
      const countedFrequency = { type: "times_per_week" as const, timesPerWeek: 2 };
      const logs = [
        { date: MONDAY, count: 8 },
        { date: THURSDAY, count: 3 }, // below target=8, does not satisfy the day
      ];
      expect(isHabitRelevantToday(countedFrequency, 8, logs, THURSDAY)).toBe(true);
    });

    it("ignores satisfied days from a previous week", () => {
      const logs = [
        { date: PREVIOUS_SUNDAY, count: 1 },
        { date: MONDAY, count: 1 },
      ];
      // Only MONDAY falls in this week — one satisfied day, target is 2, still relevant.
      expect(isHabitRelevantToday(frequency, null, logs, THURSDAY)).toBe(true);
    });

    it("resets to relevant on the new week even if last week's target was met", () => {
      const logs = [
        { date: PREVIOUS_SUNDAY, count: 1 },
        { date: "2026-11-07", count: 1 },
      ];
      expect(isHabitRelevantToday(frequency, null, logs, MONDAY)).toBe(true);
    });

    it("includes logs on the week's boundary days (Monday and Sunday)", () => {
      const logs = [
        { date: MONDAY, count: 1 },
        { date: SUNDAY, count: 1 },
      ];
      expect(isHabitRelevantToday(frequency, null, logs, SATURDAY)).toBe(false);
    });
  });
});

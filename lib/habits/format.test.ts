import { describe, expect, it } from "vitest";

import { formatHabitCount, formatStreakSk, streakUnitLabelSk } from "@/lib/habits/format";

const daily = { type: "daily" as const };
const weekly = { type: "times_per_week" as const, timesPerWeek: 3 };

describe("formatStreakSk", () => {
  it("inflects days by Slovak plural rules", () => {
    expect(formatStreakSk(0, daily)).toBe("0 dní");
    expect(formatStreakSk(1, daily)).toBe("1 deň");
    expect(formatStreakSk(3, daily)).toBe("3 dni");
    expect(formatStreakSk(5, daily)).toBe("5 dní");
  });

  it("counts weeks for times_per_week habits", () => {
    expect(formatStreakSk(1, weekly)).toBe("1 týždeň");
    expect(formatStreakSk(2, weekly)).toBe("2 týždne");
    expect(formatStreakSk(12, weekly)).toBe("12 týždňov");
  });
});

describe("streakUnitLabelSk", () => {
  it("names the unit per frequency", () => {
    expect(streakUnitLabelSk(daily)).toBe("dní");
    expect(streakUnitLabelSk({ type: "specific_weekdays", weekdays: [1, 3] })).toBe("dní");
    expect(streakUnitLabelSk(weekly)).toBe("týždňov");
  });
});

describe("formatHabitCount", () => {
  it("appends the unit only when set", () => {
    expect(formatHabitCount(3, 8, "pohárov")).toBe("3/8 pohárov");
    expect(formatHabitCount(4, 3, null)).toBe("4/3");
  });
});

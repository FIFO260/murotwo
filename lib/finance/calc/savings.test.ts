import { describe, expect, it } from "vitest";

import {
  expectedByNowCents,
  monthsLeft,
  requiredMonthlyCents,
  savedCents,
  savingsGoalsRatio,
  savingsStatus,
  savingsStatusTone,
  nextSavingsGoalStatus,
} from "@/lib/finance/calc/savings";

describe("savedCents", () => {
  it("nets contributions and withdrawals", () => {
    expect(savedCents([{ amountCents: 10000 }, { amountCents: 5000 }, { amountCents: -3000 }])).toBe(12000);
  });

  it("never goes below zero", () => {
    expect(savedCents([{ amountCents: 1000 }, { amountCents: -5000 }])).toBe(0);
    expect(savedCents([])).toBe(0);
  });
});

describe("monthsLeft", () => {
  it("counts the current month and the deadline month", () => {
    expect(monthsLeft("2026-11-24", "2026-12-31")).toBe(2);
    expect(monthsLeft("2026-11-24", "2027-06-30")).toBe(8);
  });

  it("is 1 for a deadline later this month and 0 once it has passed", () => {
    expect(monthsLeft("2026-11-24", "2026-11-30")).toBe(1);
    expect(monthsLeft("2026-11-24", "2026-11-24")).toBe(1);
    expect(monthsLeft("2026-11-24", "2026-11-23")).toBe(0);
  });
});

describe("requiredMonthlyCents", () => {
  it("spreads the rest over the open months, rounded up to whole euros", () => {
    expect(requiredMonthlyCents(100000, "2026-11-24", "2027-01-31")).toBe(33400);
    expect(requiredMonthlyCents(90000, "2026-11-24", "2027-01-31")).toBe(30000);
  });

  it("asks for everything at once after the deadline", () => {
    expect(requiredMonthlyCents(50000, "2026-11-24", "2026-10-31")).toBe(50000);
  });

  it("is null without a deadline or with nothing left", () => {
    expect(requiredMonthlyCents(50000, "2026-11-24", null)).toBeNull();
    expect(requiredMonthlyCents(0, "2026-11-24", "2027-01-31")).toBeNull();
  });
});

describe("expectedByNowCents", () => {
  it("follows a straight line from start to deadline", () => {
    expect(expectedByNowCents(100000, "2026-01-01", "2026-12-31", "2026-07-02")).toBe(50000);
  });

  it("is zero on the start day and the full target from the deadline on", () => {
    expect(expectedByNowCents(100000, "2026-01-01", "2026-12-31", "2026-01-01")).toBe(0);
    expect(expectedByNowCents(100000, "2026-01-01", "2026-12-31", "2027-03-01")).toBe(100000);
  });

  it("treats a deadline on or before the start as due in full", () => {
    expect(expectedByNowCents(100000, "2026-05-01", "2026-05-01", "2026-05-01")).toBe(100000);
  });
});

describe("savingsStatus", () => {
  const base = { targetCents: 100000, startISO: "2026-01-01", targetISO: "2026-12-31", todayISO: "2026-07-02" };

  it("is reached at or above the target, even past the deadline", () => {
    expect(savingsStatus({ ...base, savedCents: 100000, todayISO: "2027-02-01" })).toBe("reached");
  });

  it("compares with the straight-line expectation (50 000 here)", () => {
    expect(savingsStatus({ ...base, savedCents: 50000 })).toBe("on_track");
    expect(savingsStatus({ ...base, savedCents: 40000 })).toBe("slightly_behind");
    expect(savingsStatus({ ...base, savedCents: 39999 })).toBe("behind");
  });

  it("is on track on the first day", () => {
    expect(savingsStatus({ ...base, savedCents: 0, todayISO: "2026-01-01" })).toBe("on_track");
  });

  it("is overdue after the deadline and has no verdict without one", () => {
    expect(savingsStatus({ ...base, savedCents: 90000, todayISO: "2027-01-01" })).toBe("overdue");
    expect(savingsStatus({ ...base, savedCents: 10, targetISO: null })).toBe("no_deadline");
  });

  it("maps to the budget tones", () => {
    expect(savingsStatusTone("on_track")).toBe("positive");
    expect(savingsStatusTone("slightly_behind")).toBe("warning");
    expect(savingsStatusTone("overdue")).toBe("negative");
    expect(savingsStatusTone("no_deadline")).toBe("neutral");
  });
});

describe("savingsGoalsRatio", () => {
  it("is null with no linked savings goal", () => {
    expect(savingsGoalsRatio([])).toBeNull();
  });

  it("caps each goal at its target so an overshoot can't hide a gap", () => {
    expect(
      savingsGoalsRatio([
        { targetCents: 1000, savedCents: 3000 },
        { targetCents: 1000, savedCents: 0 },
      ]),
    ).toBe(0.5);
  });
});

describe("nextSavingsGoalStatus", () => {
  it("moves between active and reached with the total", () => {
    expect(nextSavingsGoalStatus("active", 1000, 1000)).toBe("reached");
    expect(nextSavingsGoalStatus("reached", 999, 1000)).toBe("active");
    expect(nextSavingsGoalStatus("active", 10, 1000)).toBe("active");
  });

  it("never touches an archived goal", () => {
    expect(nextSavingsGoalStatus("archived", 5000, 1000)).toBe("archived");
  });
});

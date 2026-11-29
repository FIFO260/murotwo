import { describe, expect, it } from "vitest";

import { allocationTotalBp, planActuals, planItemStatus, projectPlan, splitByBasisPoints } from "@/lib/finance/calc/plan";

describe("splitByBasisPoints", () => {
  it("splits exactly, giving leftover cents to the largest remainders", () => {
    expect(splitByBasisPoints(50000, [6000, 2000, 2000])).toEqual([30000, 10000, 10000]);
    expect(splitByBasisPoints(10000, [3333, 3333, 3334])).toEqual([3333, 3333, 3334]);
    const parts = splitByBasisPoints(100, [3333, 3333, 3334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("covers only the share given when it is under 100 %", () => {
    expect(splitByBasisPoints(10000, [5000])).toEqual([5000]);
  });
});

describe("planItemStatus", () => {
  it("is done at or above the plan and reports what's missing otherwise", () => {
    expect(planItemStatus(30000, 38803)).toEqual({ plannedCents: 30000, actualCents: 38803, missingCents: 0, done: true });
    expect(planItemStatus(10000, 2500)).toMatchObject({ missingCents: 7500, done: false });
    expect(planItemStatus(10000, -500)).toMatchObject({ missingCents: 10500, done: false }); // a net withdrawal widens the gap
  });
});

describe("projectPlan", () => {
  it("with 0 % return the value equals what went in", () => {
    const last = projectPlan([{ monthlyCents: 10000, annualReturnBp: 0 }], 12).at(-1)!;
    expect(last.investedCents).toBe(120000);
    expect(last.expectedCents).toBe(120000);
    expect(last.pessimisticCents).toBe(120000); // 0 − 3 p.b. never goes negative
  });

  it("compounds monthly at the item's own rate and orders the scenarios", () => {
    const points = projectPlan(
      [
        { monthlyCents: 30000, annualReturnBp: 700 },
        { monthlyCents: 10000, annualReturnBp: 300 },
      ],
      240,
    );
    const last = points.at(-1)!;
    expect(points).toHaveLength(240);
    expect(last.investedCents).toBe(9600000);
    expect(last.pessimisticCents).toBeLessThan(last.expectedCents);
    expect(last.expectedCents).toBeLessThan(last.optimisticCents);
    // 300 €/month at 7 % for 20 years ≈ 156 k €, plus 100 €/month at 3 % ≈ 33 k €.
    expect(last.expectedCents).toBeGreaterThan(18_500_000);
    expect(last.expectedCents).toBeLessThan(19_500_000);
  });
});

describe("planActuals", () => {
  it("counts buys with fees, net Portu and savings flows, only in the month", () => {
    const actual = planActuals(
      "2026-11-01",
      [
        { assetId: "vwce", type: "buy", date: "2026-11-03", amountEurCents: 38703, feeEurCents: 100 },
        { assetId: "vwce", type: "sell", date: "2026-11-10", amountEurCents: 50000, feeEurCents: 0 },
        { assetId: "vwce", type: "dividend", date: "2026-11-10", amountEurCents: 900, feeEurCents: 0 },
        { assetId: "vwce", type: "buy", date: "2026-10-31", amountEurCents: 99999, feeEurCents: 0 },
        { assetId: "portu", type: "contribution", date: "2026-11-01", amountEurCents: 20000, feeEurCents: 0 },
        { assetId: "portu", type: "contribution", date: "2026-11-01", amountEurCents: 300000, feeEurCents: 0, opening: true },
        { assetId: "portu", type: "withdrawal", date: "2026-11-20", amountEurCents: 5000, feeEurCents: 0 },
      ],
      [
        { savingsGoalId: "rezerva", date: "2026-11-05", amountCents: 10000 },
        { savingsGoalId: "rezerva", date: "2026-11-06", amountCents: -2500 },
        { savingsGoalId: "rezerva", date: "2026-12-01", amountCents: 7000 },
      ],
    );
    expect(Object.fromEntries(actual)).toEqual({ "asset:vwce": 38803, "asset:portu": 15000, "goal:rezerva": 7500 });
  });
});

describe("allocationTotalBp", () => {
  it("adds the shares", () => {
    expect(allocationTotalBp([{ percentBp: 6000 }, { percentBp: 2000 }])).toBe(8000);
  });
});

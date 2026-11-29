import { describe, expect, it } from "vitest";

import { effectiveBudgetCents } from "@/lib/finance/calc/rollover";

describe("effectiveBudgetCents", () => {
  it("returns the plain budget when rollover is off", () => {
    expect(effectiveBudgetCents({ amountCents: 20000, rollover: false }, { amountCents: 20000, spentCents: 0 })).toBe(
      20000,
    );
  });

  it("returns the plain budget when there is no previous month", () => {
    expect(effectiveBudgetCents({ amountCents: 20000, rollover: true }, null)).toBe(20000);
  });

  it("adds last month's unspent amount when rollover is on", () => {
    expect(
      effectiveBudgetCents({ amountCents: 20000, rollover: true }, { amountCents: 20000, spentCents: 15000 }),
    ).toBe(25000);
  });

  it("adds nothing when last month was fully spent", () => {
    expect(
      effectiveBudgetCents({ amountCents: 20000, rollover: true }, { amountCents: 20000, spentCents: 20000 }),
    ).toBe(20000);
  });

  it("never subtracts when last month was overspent", () => {
    expect(
      effectiveBudgetCents({ amountCents: 20000, rollover: true }, { amountCents: 20000, spentCents: 25000 }),
    ).toBe(20000);
  });
});

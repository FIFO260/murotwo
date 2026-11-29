import { describe, expect, it } from "vitest";

import { accountBalanceCents } from "@/lib/finance/calc/balance";

describe("accountBalanceCents", () => {
  it("returns the opening balance when there are no transactions", () => {
    expect(accountBalanceCents(10000, [])).toBe(10000);
  });

  it("sums signed amounts onto the opening balance", () => {
    const transactions = [{ amount_cents: -2500 }, { amount_cents: 150000 }, { amount_cents: -6500 }];
    expect(accountBalanceCents(10000, transactions)).toBe(10000 - 2500 + 150000 - 6500);
  });

  it("handles a transfer pair without special-casing (opposite signs cancel across accounts)", () => {
    // One account's outgoing leg.
    expect(accountBalanceCents(10000, [{ amount_cents: -5000 }])).toBe(5000);
    // The other account's incoming leg.
    expect(accountBalanceCents(0, [{ amount_cents: 5000 }])).toBe(5000);
  });
});

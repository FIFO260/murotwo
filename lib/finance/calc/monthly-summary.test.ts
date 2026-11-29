import { describe, expect, it } from "vitest";

import { monthlySummary } from "@/lib/finance/calc/monthly-summary";

describe("monthlySummary", () => {
  it("splits positive and negative amounts into income and expense", () => {
    const transactions = [
      { amount_cents: 245000, transfer_group_id: null },
      { amount_cents: -2490, transfer_group_id: null },
      { amount_cents: -65000, transfer_group_id: null },
    ];
    expect(monthlySummary(transactions)).toEqual({ incomeCents: 245000, expenseCents: 67490 });
  });

  it("excludes transfer legs from both totals", () => {
    const transactions = [
      { amount_cents: -50000, transfer_group_id: "group-1" },
      { amount_cents: 50000, transfer_group_id: "group-1" },
      { amount_cents: -1000, transfer_group_id: null },
    ];
    expect(monthlySummary(transactions)).toEqual({ incomeCents: 0, expenseCents: 1000 });
  });

  it("excludes debt transactions (the Dlhy categories) like transfers", () => {
    const transactions = [
      { amount_cents: 20000, transfer_group_id: null, category_id: "debts-income" },
      { amount_cents: -5000, transfer_group_id: null, category_id: "debts-expense" },
      { amount_cents: -1000, transfer_group_id: null, category_id: "food" },
    ];
    const excluded = new Set(["debts-income", "debts-expense"]);
    expect(monthlySummary(transactions, excluded)).toEqual({ incomeCents: 0, expenseCents: 1000 });
  });

  it("returns zeros for an empty month", () => {
    expect(monthlySummary([])).toEqual({ incomeCents: 0, expenseCents: 0 });
  });
});

import { describe, expect, it } from "vitest";

import { netWorthDailyTotals } from "@/lib/finance/calc/net-worth-history";

describe("netWorthDailyTotals", () => {
  it("returns the opening balance before any transactions", () => {
    const accounts = [{ id: "a1", opening_balance_cents: 10000 }];
    expect(netWorthDailyTotals(accounts, [], ["2026-01-01"])).toEqual([10000]);
  });

  it("accumulates transactions up to and including each date", () => {
    const accounts = [{ id: "a1", opening_balance_cents: 10000 }];
    const transactions = [
      { account_id: "a1", date: "2026-01-02", amount_cents: -2000 },
      { account_id: "a1", date: "2026-01-04", amount_cents: 5000 },
    ];

    expect(netWorthDailyTotals(accounts, transactions, ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"])).toEqual([
      10000, 8000, 8000, 13000,
    ]);
  });

  it("sums across multiple accounts", () => {
    const accounts = [
      { id: "a1", opening_balance_cents: 10000 },
      { id: "a2", opening_balance_cents: 5000 },
    ];
    const transactions = [{ account_id: "a2", date: "2026-01-01", amount_cents: 1000 }];

    expect(netWorthDailyTotals(accounts, transactions, ["2026-01-01"])).toEqual([16000]);
  });

  it("ignores transactions after the date being evaluated", () => {
    const accounts = [{ id: "a1", opening_balance_cents: 0 }];
    const transactions = [{ account_id: "a1", date: "2026-01-10", amount_cents: 99999 }];
    expect(netWorthDailyTotals(accounts, transactions, ["2026-01-01"])).toEqual([0]);
  });
});

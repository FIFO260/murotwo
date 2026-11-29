import { describe, expect, it } from "vitest";

import { parseDecimal } from "@/lib/decimal";
import {
  accountAmountCents,
  assetResult,
  firstOversell,
  heldQuantity,
  portfolioDailyValues,
  portfolioTotals,
  positionOf,
  type AssetInput,
  type Trade,
} from "@/lib/finance/calc/portfolio";

const d = (text: string) => parseDecimal(text)!;
let seq = 0;
function trade(overrides: Partial<Trade> & Pick<Trade, "type" | "date">): Trade {
  seq += 1;
  return { id: `t${seq}`, createdAt: `2026-01-01T00:00:${String(seq).padStart(2, "0")}Z`, quantity: null, amountEurCents: 0, feeEurCents: 0, ...overrides };
}

const vwce: AssetInput = {
  kind: "etf",
  currency: "EUR",
  trades: [
    trade({ type: "buy", date: "2026-01-10", quantity: d("10"), amountEurCents: 100000, feeEurCents: 100 }),
    trade({ type: "buy", date: "2026-02-10", quantity: d("10"), amountEurCents: 120000 }),
  ],
  prices: [
    { date: "2026-11-23", close: d("130") },
    { date: "2026-11-24", close: d("131.5") },
  ],
};

describe("positionOf", () => {
  it("adds buys at cost including the fee", () => {
    expect(positionOf(vwce)).toEqual({
      quantity: d("20"),
      investedEurCents: 220100,
      realizedEurCents: 0,
      dividendsEurCents: 0,
      feesEurCents: 0,
    });
  });

  it("realises the average-cost share on a partial sale", () => {
    const asset = { ...vwce, trades: [...vwce.trades, trade({ type: "sell", date: "2026-03-01", quantity: d("5"), amountEurCents: 65000, feeEurCents: 50 })] };
    const position = positionOf(asset);
    // cost per piece 110,05 → 5 pieces 550,25; realised 650 − 0,50 − 550,25
    expect(position.quantity).toBe(d("15"));
    expect(position.investedEurCents).toBe(220100 - 55025);
    expect(position.realizedEurCents).toBe(65000 - 50 - 55025);
  });

  it("counts dividends net of their fee and standalone fees", () => {
    const asset = {
      ...vwce,
      trades: [
        ...vwce.trades,
        trade({ type: "dividend", date: "2026-04-01", amountEurCents: 1240, feeEurCents: 40 }),
        trade({ type: "fee", date: "2026-04-02", amountEurCents: 300 }),
      ],
    };
    expect(positionOf(asset)).toMatchObject({ dividendsEurCents: 1200, feesEurCents: 300 });
  });

  it("stops at asOf", () => {
    expect(positionOf(vwce, "2026-01-31").quantity).toBe(d("10"));
  });
});

describe("firstOversell / heldQuantity", () => {
  it("catches a sale of more than is held (10 MSFT with 3 held)", () => {
    const buy = trade({ type: "buy", date: "2026-01-01", quantity: d("3"), amountEurCents: 1 });
    const sell = trade({ type: "sell", date: "2026-02-01", quantity: d("10"), amountEurCents: 1 });
    expect(firstOversell([buy, sell])).toBe(sell);
    expect(firstOversell([buy])).toBeNull();
  });

  it("checks the date order — a sale before the buy is an oversell", () => {
    const buy = trade({ type: "buy", date: "2026-03-01", quantity: d("3"), amountEurCents: 1 });
    const sell = trade({ type: "sell", date: "2026-02-01", quantity: d("1"), amountEurCents: 1 });
    expect(firstOversell([buy, sell])).toBe(sell);
  });

  it("catches deleting a buy that a later sale needs", () => {
    const sell = trade({ type: "sell", date: "2026-03-01", quantity: d("15"), amountEurCents: 1 });
    expect(firstOversell([vwce.trades[0], sell])).toBe(sell);
  });

  it("reports pieces held at a date", () => {
    expect(heldQuantity(vwce.trades, "2026-01-31")).toBe(d("10"));
    expect(heldQuantity(vwce.trades)).toBe(d("20"));
  });
});

describe("assetResult", () => {
  it("values at the latest close and the change against the one before", () => {
    const result = assetResult(vwce, null);
    expect(result.valueEurCents).toBe(263000);
    expect(result.dayChangeEurCents).toBe(3000);
    expect(result.unrealizedEurCents).toBe(263000 - 220100);
    expect(result.priceDate).toBe("2026-11-24");
  });

  it("converts a USD asset by the rate per EUR", () => {
    const msft: AssetInput = {
      kind: "stock",
      currency: "USD",
      trades: [trade({ type: "buy", date: "2026-09-01", quantity: d("3"), amountEurCents: 111240 })],
      prices: [{ date: "2026-11-24", close: d("468.30") }],
    };
    expect(assetResult(msft, d("1.056")).valueEurCents).toBe(133040);
  });

  it("keeps realised gain in the total after a full sale and marks the asset sold", () => {
    const asset = { ...vwce, trades: [...vwce.trades, trade({ type: "sell", date: "2026-11-01", quantity: d("20"), amountEurCents: 260000 })] };
    const result = assetResult(asset, null);
    expect(result.sold).toBe(true);
    expect(result.valueEurCents).toBe(0);
    expect(result.investedEurCents).toBe(0);
    expect(result.totalGainEurCents).toBe(260000 - 220100);
  });

  it("values at cost when there is no price yet", () => {
    const result = assetResult({ ...vwce, prices: [] }, null);
    expect(result).toMatchObject({ valueEurCents: 220100, priceMissing: true, totalGainEurCents: 0 });
  });

  it("values a managed portfolio by its snapshot plus contributions since", () => {
    const portu: AssetInput = {
      kind: "managed",
      currency: "EUR",
      trades: [
        trade({ type: "contribution", date: "2026-01-01", amountEurCents: 300000 }),
        trade({ type: "contribution", date: "2026-08-01", amountEurCents: 60000 }),
        trade({ type: "contribution", date: "2026-11-01", amountEurCents: 20000 }),
        trade({ type: "withdrawal", date: "2026-11-02", amountEurCents: 5000 }),
      ],
      prices: [{ date: "2026-10-02", close: d("3912.40") }],
    };
    const result = assetResult(portu, null);
    expect(result.valueEurCents).toBe(391240 + 20000 - 5000);
    expect(result.investedEurCents).toBe(375000);
    expect(result.totalGainEurCents).toBe(406240 - 375000);
    expect(result.sold).toBe(false);
  });
});

describe("managed snapshot on the contribution's day", () => {
  it("counts a same-day contribution entered after the snapshot, not one entered before", () => {
    const snapshot = { date: "2026-11-25", close: d("1100"), recordedAt: "2026-11-25T10:00:00Z" };
    const before = trade({ type: "contribution", date: "2026-11-25", createdAt: "2026-11-25T09:00:00Z", amountEurCents: 100000 });
    const after = trade({ type: "contribution", date: "2026-11-25", createdAt: "2026-11-25T11:00:00Z", amountEurCents: 20000 });
    const portu: AssetInput = { kind: "managed", currency: "EUR", trades: [before, after], prices: [snapshot] };
    expect(assetResult(portu, null).valueEurCents).toBe(110000 + 20000);
  });
});

describe("portfolioTotals and daily values", () => {
  it("sums value, invested, gain and day change", () => {
    const totals = portfolioTotals([assetResult(vwce, null), assetResult(vwce, null)]);
    expect(totals).toEqual({ valueEurCents: 526000, investedEurCents: 440200, totalGainEurCents: 85800, dayChangeEurCents: 6000 });
  });

  it("carries the last close over days without a price and starts at the opening date", () => {
    const points = portfolioDailyValues([{ asset: vwce, ratePerEur: null }], ["2026-01-05", "2026-11-23", "2026-11-25"]);
    expect(points).toEqual([
      { date: "2026-01-05", valueEurCents: 0, investedEurCents: 0 },
      { date: "2026-11-23", valueEurCents: 260000, investedEurCents: 220100 },
      { date: "2026-11-25", valueEurCents: 263000, investedEurCents: 220100 },
    ]);
  });
});

describe("accountAmountCents", () => {
  it("moves the broker account the right way", () => {
    expect(accountAmountCents("buy", 10000, 100)).toBe(-10100);
    expect(accountAmountCents("sell", 10000, 100)).toBe(9900);
    expect(accountAmountCents("dividend", 500, 50)).toBe(450);
    expect(accountAmountCents("fee", 300, 0)).toBe(-300);
    expect(accountAmountCents("contribution", 20000, 0)).toBe(-20000);
    expect(accountAmountCents("withdrawal", 20000, 0)).toBe(20000);
  });
});

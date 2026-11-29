import { convertToEurCents, decimalToCents, mulToCents, proportionalCents, type Decimal } from "@/lib/decimal";

// Portfolio math (F6 A7): average-cost positions, frozen EUR cost basis,
// managed portfolios (Portu) valued from snapshots. Pure — prices, FX rates
// and trades come in, cents go out. Quantities and prices are Decimal.

/**
 * Note on the entry "Už ho vlastníš?" creates: money the owner already had, not
 * this month's saving — the plan's checklist skips it (calc/plan.ts).
 */
export const OPENING_NOTE = "Počiatočná pozícia";

export type AssetKind = "etf" | "stock" | "crypto" | "managed";
export type TradeType = "buy" | "sell" | "dividend" | "fee" | "contribution" | "withdrawal";

export type Trade = {
  id: string;
  type: TradeType;
  date: string;
  /** Same-day order (created_at) — a sell entered after a buy that day comes after it. */
  createdAt: string;
  /** Pieces for buy/sell, null otherwise. */
  quantity: Decimal | null;
  /** Frozen EUR amount without the fee (for a fee: the fee itself). */
  amountEurCents: number;
  feeEurCents: number;
};

/**
 * Close per piece in the asset's currency; for a managed asset the whole
 * portfolio's value in EUR. `recordedAt` (when it was typed) tells a
 * same-day contribution made after the snapshot from one it already includes.
 */
export type PricePoint = { date: string; close: Decimal; recordedAt?: string };

export type AssetInput = {
  kind: AssetKind;
  currency: string;
  trades: Trade[];
  /** Any order. */
  prices: PricePoint[];
};

export type Position = {
  quantity: Decimal;
  /** What's still invested: cost of the pieces held (average cost) or, for managed, contributions − withdrawals. */
  investedEurCents: number;
  realizedEurCents: number;
  dividendsEurCents: number;
  feesEurCents: number;
};

export function sortTrades<T extends Pick<Trade, "date" | "createdAt" | "id">>(trades: T[]): T[] {
  return [...trades].sort((a, b) =>
    a.date !== b.date
      ? a.date < b.date
        ? -1
        : 1
      : a.createdAt !== b.createdAt
        ? a.createdAt < b.createdAt
          ? -1
          : 1
        : a.id < b.id
          ? -1
          : 1,
  );
}

/**
 * The first trade at which the held quantity would drop below zero, or null.
 * Run over the trades as they'd be after a change — a new sell, or deleting a
 * buy that a later sell relied on (the owner's test: sold 10 MSFT with 3 held).
 */
export function firstOversell<T extends Pick<Trade, "type" | "date" | "createdAt" | "id" | "quantity">>(trades: T[]): T | null {
  let held = 0n;
  for (const trade of sortTrades(trades)) {
    if (trade.type === "buy") held += trade.quantity ?? 0n;
    else if (trade.type === "sell") {
      held -= trade.quantity ?? 0n;
      if (held < 0n) return trade;
    }
  }
  return null;
}

/** Pieces held at the end of `asOf` (all trades when omitted). */
export function heldQuantity(trades: Pick<Trade, "type" | "date" | "quantity">[], asOf?: string): Decimal {
  let held = 0n;
  for (const trade of trades) {
    if (asOf !== undefined && trade.date > asOf) continue;
    if (trade.type === "buy") held += trade.quantity ?? 0n;
    else if (trade.type === "sell") held -= trade.quantity ?? 0n;
  }
  return held;
}

/** Average-cost position from the trades up to `asOf`. A sale realises its share of the cost. */
export function positionOf(asset: Pick<AssetInput, "kind" | "trades">, asOf?: string): Position {
  let quantity = 0n;
  let invested = 0;
  let realized = 0;
  let dividends = 0;
  let fees = 0;
  for (const trade of sortTrades(asset.trades)) {
    if (asOf !== undefined && trade.date > asOf) break;
    switch (trade.type) {
      case "buy":
        quantity += trade.quantity ?? 0n;
        invested += trade.amountEurCents + trade.feeEurCents;
        break;
      case "sell": {
        const sold = trade.quantity ?? 0n;
        const share = quantity > 0n ? proportionalCents(invested, sold < quantity ? sold : quantity, quantity) : 0;
        realized += trade.amountEurCents - trade.feeEurCents - share;
        invested -= share;
        quantity -= sold;
        break;
      }
      case "dividend":
        dividends += trade.amountEurCents - trade.feeEurCents;
        break;
      case "fee":
        fees += trade.amountEurCents + trade.feeEurCents;
        break;
      case "contribution":
        invested += trade.amountEurCents;
        break;
      case "withdrawal":
        invested -= trade.amountEurCents;
        break;
    }
  }
  return { quantity, investedEurCents: invested, realizedEurCents: realized, dividendsEurCents: dividends, feesEurCents: fees };
}

function latestPrice(prices: PricePoint[], asOf?: string, before?: string): PricePoint | null {
  let best: PricePoint | null = null;
  for (const price of prices) {
    if (asOf !== undefined && price.date > asOf) continue;
    if (before !== undefined && price.date >= before) continue;
    if (!best || price.date > best.date) best = price;
  }
  return best;
}

export type Valuation = {
  valueEurCents: number;
  /** Date of the price or snapshot used; null = none yet. */
  priceDate: string | null;
  /** No price at all: valued at cost (Muro rule), shown with a warning. */
  priceMissing: boolean;
};

/**
 * Value in EUR at `asOf`. `ratePerEur` = units of the asset's currency per
 * 1 EUR (null for EUR). Managed: last snapshot plus contributions −
 * withdrawals since — a contribution counts at once, not only at the next
 * snapshot (on the snapshot's own day: if it was entered after the snapshot).
 */
export function valuationOf(asset: AssetInput, ratePerEur: Decimal | null, asOf?: string, priceBefore?: string): Valuation {
  const price = latestPrice(asset.prices, asOf, priceBefore);
  if (asset.kind === "managed") {
    if (!price) return { valueEurCents: positionOf(asset, asOf).investedEurCents, priceDate: null, priceMissing: true };
    let since = 0;
    for (const trade of asset.trades) {
      if (asOf !== undefined && trade.date > asOf) continue;
      const after =
        trade.date > price.date ||
        (trade.date === price.date && price.recordedAt !== undefined && trade.createdAt > price.recordedAt);
      if (!after) continue;
      if (trade.type === "contribution") since += trade.amountEurCents;
      else if (trade.type === "withdrawal") since -= trade.amountEurCents;
    }
    return { valueEurCents: decimalToCents(price.close) + since, priceDate: price.date, priceMissing: false };
  }
  const position = positionOf(asset, asOf);
  if (position.quantity <= 0n) return { valueEurCents: 0, priceDate: price?.date ?? null, priceMissing: false };
  if (!price) return { valueEurCents: position.investedEurCents, priceDate: null, priceMissing: true };
  const cents = mulToCents(position.quantity, price.close);
  return {
    valueEurCents: ratePerEur === null ? cents : convertToEurCents(cents, ratePerEur),
    priceDate: price.date,
    priceMissing: false,
  };
}

export type AssetResult = Position & {
  valueEurCents: number;
  priceDate: string | null;
  priceMissing: boolean;
  /** value − invested, for what's still held. */
  unrealizedEurCents: number;
  /** unrealised + realised + dividends − fees (the owner, 25. 11. 2026). */
  totalGainEurCents: number;
  /** Change against the close before the latest one (same pieces); 0 without two prices. */
  dayChangeEurCents: number;
  /** Fully sold: nothing held, but trades exist — listed under "Predané". */
  sold: boolean;
};

export function assetResult(asset: AssetInput, ratePerEur: Decimal | null, asOf?: string): AssetResult {
  const position = positionOf(asset, asOf);
  const valuation = valuationOf(asset, ratePerEur, asOf);
  const previous =
    asset.kind !== "managed" && valuation.priceDate
      ? valuationOf(asset, ratePerEur, asOf, valuation.priceDate)
      : null;
  const unrealized = valuation.valueEurCents - position.investedEurCents;
  return {
    ...position,
    ...valuation,
    unrealizedEurCents: unrealized,
    totalGainEurCents: unrealized + position.realizedEurCents + position.dividendsEurCents - position.feesEurCents,
    dayChangeEurCents: previous && !previous.priceMissing ? valuation.valueEurCents - previous.valueEurCents : 0,
    sold: asset.kind !== "managed" && position.quantity <= 0n && asset.trades.length > 0,
  };
}

export type PortfolioTotals = {
  valueEurCents: number;
  investedEurCents: number;
  totalGainEurCents: number;
  dayChangeEurCents: number;
};

export function portfolioTotals(results: AssetResult[]): PortfolioTotals {
  return results.reduce<PortfolioTotals>(
    (sum, result) => ({
      valueEurCents: sum.valueEurCents + result.valueEurCents,
      investedEurCents: sum.investedEurCents + result.investedEurCents,
      totalGainEurCents: sum.totalGainEurCents + result.totalGainEurCents,
      dayChangeEurCents: sum.dayChangeEurCents + result.dayChangeEurCents,
    }),
    { valueEurCents: 0, investedEurCents: 0, totalGainEurCents: 0, dayChangeEurCents: 0 },
  );
}

/**
 * Value and money still invested per date, for the chart. Days without a
 * price (weekends, holidays) carry the last known close. Uses today's FX
 * rate for every date — the cost basis is frozen anyway, and the line is a
 * picture of the trend, not an accounting record.
 */
export function portfolioDailyValues(
  assets: { asset: AssetInput; ratePerEur: Decimal | null }[],
  dates: string[],
): { date: string; valueEurCents: number; investedEurCents: number }[] {
  return dates.map((date) => {
    let value = 0;
    let invested = 0;
    for (const { asset, ratePerEur } of assets) {
      value += valuationOf(asset, ratePerEur, date).valueEurCents;
      invested += positionOf(asset, date).investedEurCents;
    }
    return { date, valueEurCents: value, investedEurCents: invested };
  });
}

/** Account movement of an investment transaction (EUR cents, signed): what the broker account gains or loses. */
export function accountAmountCents(type: TradeType, amountEurCents: number, feeEurCents: number): number {
  switch (type) {
    case "buy":
      return -(amountEurCents + feeEurCents);
    case "sell":
    case "dividend":
      return amountEurCents - feeEurCents;
    case "fee":
      return -(amountEurCents + feeEurCents);
    case "contribution":
      return -amountEurCents;
    case "withdrawal":
      return amountEurCents;
  }
}

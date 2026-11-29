import "server-only";

import { addDaysISO } from "@/lib/dates";
import { decimalToString, formatDecimal, parseDecimal, proportionalCents, type Decimal } from "@/lib/decimal";
import {
  assetResult,
  portfolioDailyValues,
  portfolioTotals,
  sortTrades,
  type AssetInput,
  type AssetKind,
  type PortfolioTotals,
  type TradeType,
} from "@/lib/finance/calc/portfolio";
import { priceNote } from "@/lib/finance/calc/prices";
import { getLatestRatesPerEur } from "@/lib/finance/fx/frankfurter";
import { isEodhdConfigured } from "@/lib/finance/prices/eodhd";
import { createClient } from "@/lib/supabase/server";

const ASSET_COLUMNS =
  "id, symbol, name, kind, currency, price_provider, provider_id, account_id, broker, archived, created_at, price_check_error";
const TRADE_COLUMNS =
  // One literal: supabase-js infers the row type from it (a concatenation loses that).
  "id, asset_id, type, date, quantity::text, amount_cents, currency, amount_eur_cents, fee_eur_cents, transaction_id, account_id, note, created_at";
const PRICE_COLUMNS = "asset_id, date, close::text, updated_at";

/** Calm, distinct dots for positions and the allocation bar, by creation order. */
const ASSET_COLORS = ["#7c5cff", "#22d3ee", "#facc15", "#34d399", "#f472b6", "#fb923c", "#60a5fa", "#a3e635"];
const HISTORY_DAYS = 365;
const HISTORY_STEP_DAYS = 7;

export type TradeView = {
  id: string;
  type: TradeType;
  date: string;
  /** Formatted pieces ("42,315"), buy/sell only. */
  quantity: string | null;
  amountCents: number;
  currency: string;
  amountEurCents: number;
  feeEurCents: number;
  /** Recorded on an account too (deleting the trade removes that transaction). */
  transaction: boolean;
  note: string | null;
};

export type AssetView = {
  id: string;
  symbol: string;
  name: string;
  kind: AssetKind;
  currency: string;
  priceProvider: "eodhd" | "coingecko" | "manual";
  providerId: string | null;
  accountId: string | null;
  broker: string | null;
  archived: boolean;
  color: string;
  /** Formatted pieces held; "" for a managed portfolio. */
  quantity: string;
  /** Exact pieces held (decimal text) — the sell form checks against it. */
  quantityExact: string;
  averageEurCents: number;
  /** Latest close per piece in the asset's currency as decimal text; managed: its last snapshot. */
  latestClose: string | null;
  investedEurCents: number;
  valueEurCents: number;
  unrealizedEurCents: number;
  realizedEurCents: number;
  dividendsEurCents: number;
  feesEurCents: number;
  totalGainEurCents: number;
  dayChangeEurCents: number;
  priceDate: string | null;
  priceMissing: boolean;
  /** Foreign currency without an ECB rate right now — valued at cost. */
  rateMissing: boolean;
  sold: boolean;
  trades: TradeView[];
};

export type InvestmentsData = {
  /** Not archived: held, managed and sold ("Predané"). */
  assets: AssetView[];
  archived: AssetView[];
  totals: PortfolioTotals;
  history: { date: string; valueEurCents: number; investedEurCents: number }[];
  /** Newest automatic close among the assets (for "Ceny k …"). */
  pricesAsOf: string | null;
  eodhdConfigured: boolean;
  /** Quiet line when automatic ETF prices aren't coming (no key, refused key, daily limit) — calc/prices. */
  priceNote: string | null;
};

const ONE: Decimal = parseDecimal("1")!;

/**
 * The page's data (`history` weekly over the last year). The Overview passes
 * its own `historyDates` (daily, last 30 days) for the sparklines.
 */
export async function getInvestmentsData(todayISO: string, historyDates?: string[]): Promise<InvestmentsData> {
  const supabase = await createClient();
  const [assets, trades, prices] = await Promise.all([
    supabase.from("assets").select(ASSET_COLUMNS).order("created_at"),
    supabase.from("investment_transactions").select(TRADE_COLUMNS),
    supabase.from("asset_prices").select(PRICE_COLUMNS),
  ]);
  if (assets.error) throw assets.error;
  if (trades.error) throw trades.error;
  if (prices.error) throw prices.error;

  const rates = await getLatestRatesPerEur(assets.data.map((asset) => asset.currency));

  const computed = assets.data.map((asset, index) => {
    const own = trades.data.filter((trade) => trade.asset_id === asset.id);
    const input: AssetInput = {
      kind: asset.kind as AssetKind,
      currency: asset.currency,
      trades: own.map((trade) => ({
        id: trade.id,
        type: trade.type as TradeType,
        date: trade.date,
        createdAt: trade.created_at,
        quantity: trade.quantity === null ? null : parseDecimal(trade.quantity),
        amountEurCents: trade.amount_eur_cents,
        feeEurCents: trade.fee_eur_cents,
      })),
      prices: prices.data
        .filter((price) => price.asset_id === asset.id)
        .map((price) => ({ date: price.date, close: parseDecimal(price.close) ?? 0n, recordedAt: price.updated_at })),
    };
    const foreign = asset.currency !== "EUR" && asset.kind !== "managed";
    const rate = foreign ? (rates.get(asset.currency) ?? null) : null;
    const rateMissing = foreign && rate === null;
    // Without a rate a foreign close can't be turned into EUR — value at cost, with a warning.
    const valued = rateMissing ? { ...input, prices: [] } : input;
    const result = assetResult(valued, rate);
    const latest = [...input.prices].sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null;
    const byId = new Map(own.map((trade) => [trade.id, trade]));

    const view: AssetView = {
      id: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      kind: asset.kind as AssetKind,
      currency: asset.currency,
      priceProvider: asset.price_provider as AssetView["priceProvider"],
      providerId: asset.provider_id,
      accountId: asset.account_id,
      broker: asset.broker,
      archived: asset.archived,
      color: ASSET_COLORS[index % ASSET_COLORS.length],
      quantity: asset.kind === "managed" ? "" : formatDecimal(result.quantity),
      quantityExact: decimalToString(result.quantity),
      averageEurCents: result.quantity > 0n ? proportionalCents(result.investedEurCents, ONE, result.quantity) : 0,
      latestClose: latest ? decimalToString(latest.close) : null,
      investedEurCents: result.investedEurCents,
      valueEurCents: result.valueEurCents,
      unrealizedEurCents: result.unrealizedEurCents,
      realizedEurCents: result.realizedEurCents,
      dividendsEurCents: result.dividendsEurCents,
      feesEurCents: result.feesEurCents,
      totalGainEurCents: result.totalGainEurCents,
      dayChangeEurCents: result.dayChangeEurCents,
      priceDate: latest?.date ?? null,
      priceMissing: result.priceMissing,
      rateMissing,
      sold: result.sold,
      trades: sortTrades(input.trades)
        .reverse()
        .map((trade) => {
          const row = byId.get(trade.id)!;
          return {
            id: trade.id,
            type: trade.type,
            date: trade.date,
            quantity: trade.quantity === null ? null : formatDecimal(trade.quantity),
            amountCents: row.amount_cents,
            currency: row.currency,
            amountEurCents: row.amount_eur_cents,
            feeEurCents: row.fee_eur_cents,
            transaction: row.transaction_id !== null,
            note: row.note,
          };
        }),
    };
    return { view, input: valued, rate, result };
  });

  const active = computed.filter((entry) => !entry.view.archived);
  const totals = portfolioTotals(active.map((entry) => entry.result));

  const firstTrade = active
    .flatMap((entry) => entry.input.trades.map((trade) => trade.date))
    .sort()[0];
  const yearAgo = addDaysISO(todayISO, -HISTORY_DAYS);
  const start = firstTrade && firstTrade > yearAgo ? firstTrade : yearAgo;
  const dates: string[] = historyDates ? [...historyDates] : [];
  if (!historyDates) {
    for (let date = start; date < todayISO; date = addDaysISO(date, HISTORY_STEP_DAYS)) dates.push(date);
    dates.push(todayISO);
  }

  return {
    assets: active.map((entry) => entry.view),
    archived: computed.filter((entry) => entry.view.archived).map((entry) => entry.view),
    totals,
    history: firstTrade || historyDates
      ? portfolioDailyValues(
          active.map((entry) => ({ asset: entry.input, ratePerEur: entry.rate })),
          dates,
        )
      : [],
    pricesAsOf:
      active
        .filter((entry) => entry.view.priceProvider === "eodhd" && entry.view.priceDate)
        .map((entry) => entry.view.priceDate!)
        .sort()
        .at(-1) ?? null,
    eodhdConfigured: isEodhdConfigured(),
    priceNote: priceNote({
      configured: isEodhdConfigured(),
      assets: assets.data
        .filter((asset) => !asset.archived)
        .map((asset) => ({ kind: asset.kind, priceProvider: asset.price_provider, checkError: asset.price_check_error })),
    }),
  };
}

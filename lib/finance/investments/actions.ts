"use server";

import type { SupabaseClient } from "@supabase/supabase-js";

import { getCurrentUser } from "@/lib/auth/dal";
import { addDaysISO, todayInTimeZone, toLocalISODate } from "@/lib/dates";
import {
  convertToEurCents,
  decimalFromCents,
  formatDecimal,
  mulToCents,
  parseDecimal,
  proportionalCents,
  type Decimal,
} from "@/lib/decimal";
import { accountAmountCents, firstOversell, heldQuantity, OPENING_NOTE, type TradeType } from "@/lib/finance/calc/portfolio";
import { ensureSystemCategoryId } from "@/lib/finance/categories/system";
import { getRatePerEur } from "@/lib/finance/fx/frankfurter";
import { refreshStalePrices } from "@/lib/finance/investments/prices";
import { revalidateInvestmentPaths } from "@/lib/finance/investments/revalidate";
import {
  addTradeSchema,
  assetIdSchema,
  createAssetSchema,
  setPriceSchema,
  tradeIdSchema,
  updateAssetSchema,
  type AddTradeInput,
  type AssetIdInput,
  type CreateAssetInput,
  type SetPriceInput,
  type TradeIdInput,
  type UpdateAssetInput,
} from "@/lib/finance/investments/schemas";
import { fetchEodHistory, PRICE_ERROR_MESSAGES, PriceProviderError } from "@/lib/finance/prices/eodhd";
import { formatIsoDate } from "@/lib/format";
import { numericParam } from "@/lib/supabase/numeric";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

type ActionResult = { error: string | null };
type Client = SupabaseClient<Database>;

const TRADE_LABELS: Record<TradeType, string> = {
  buy: "Nákup",
  sell: "Predaj",
  dividend: "Dividenda",
  fee: "Poplatok",
  contribution: "Vklad",
  withdrawal: "Výber",
};

function todayISO() {
  return toLocalISODate(todayInTimeZone());
}

/** Amount (and fee) in the asset's currency → frozen EUR: 1:1, a hand-typed EUR total, or the ECB rate of the day. */
async function toEur(
  currency: string,
  date: string,
  amountCents: number,
  feeCents: number,
  amountEurOverride?: number,
): Promise<{ amountEurCents: number; feeEurCents: number } | null> {
  if (currency === "EUR") return { amountEurCents: amountCents, feeEurCents: feeCents };
  if (amountEurOverride !== undefined) {
    // The fee follows the same effective rate as the amount typed by hand.
    const feeEurCents =
      amountCents > 0 ? proportionalCents(feeCents, decimalFromCents(amountEurOverride), decimalFromCents(amountCents)) : 0;
    return { amountEurCents: amountEurOverride, feeEurCents };
  }
  const rate = await getRatePerEur(currency, date);
  if (rate === null) return null;
  return { amountEurCents: convertToEurCents(amountCents, rate), feeEurCents: convertToEurCents(feeCents, rate) };
}

async function existingTrades(supabase: Client, assetId: string) {
  const { data, error } = await supabase
    .from("investment_transactions")
    .select("id, type, date, quantity::text, created_at")
    .eq("asset_id", assetId);
  if (error) return null;
  return data.map((trade) => ({
    id: trade.id,
    type: trade.type as TradeType,
    date: trade.date,
    createdAt: trade.created_at,
    quantity: trade.quantity === null ? null : parseDecimal(trade.quantity),
  }));
}

export async function createAsset(input: CreateAssetInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createAssetSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { kind, name, currency, priceProvider, providerId, accountId, broker, opening } = parsed.data;
  const managed = kind === "managed";
  const symbol = managed ? name.toUpperCase().slice(0, 30) : parsed.data.symbol!.toUpperCase();

  // The opening position is priced before anything is written, so a missing FX rate writes nothing.
  let openingBuy: { quantity: Decimal; amountCents: number; amountEurCents: number } | null = null;
  if (opening && !managed && (opening.quantity || opening.averagePrice)) {
    if (!opening.quantity || !opening.averagePrice) return { error: "Vyplň kusy aj priemernú cenu, alebo nič." };
    const quantity = parseDecimal(opening.quantity)!;
    const amountCents = mulToCents(quantity, parseDecimal(opening.averagePrice)!);
    const eur = await toEur(currency, opening.date, amountCents, 0);
    if (!eur) return { error: "Kurz ECB k dátumu sa nepodarilo načítať — skús to o chvíľu." };
    openingBuy = { quantity, amountCents, amountEurCents: eur.amountEurCents };
  }

  const supabase = await createClient();
  const { data: asset, error } = await supabase
    .from("assets")
    .insert({
      user_id: user.id,
      symbol,
      name,
      kind,
      currency: managed ? "EUR" : currency,
      price_provider: priceProvider,
      provider_id: priceProvider === "eodhd" ? providerId!.toUpperCase() : null,
      account_id: accountId,
      broker: managed ? broker || null : null,
    })
    .select("id")
    .single();
  if (error || !asset) {
    if (error?.code === "23505") return { error: "Toto aktívum už máš." };
    return { error: "Aktívum sa nepodarilo pridať." };
  }

  const openingErrors: string[] = [];
  if (openingBuy && opening) {
    const { error: buyError } = await supabase.from("investment_transactions").insert({
      user_id: user.id,
      asset_id: asset.id,
      type: "buy",
      date: opening.date,
      quantity: numericParam(openingBuy.quantity),
      amount_cents: openingBuy.amountCents,
      currency,
      amount_eur_cents: openingBuy.amountEurCents,
      note: OPENING_NOTE,
    });
    if (buyError) openingErrors.push("buy");
  }
  if (managed && opening?.investedCents) {
    const { error: contributionError } = await supabase.from("investment_transactions").insert({
      user_id: user.id,
      asset_id: asset.id,
      type: "contribution",
      date: opening.date,
      amount_cents: opening.investedCents,
      currency: "EUR",
      amount_eur_cents: opening.investedCents,
      note: OPENING_NOTE,
    });
    if (contributionError) openingErrors.push("contribution");
  }
  if (managed && opening?.valueCents) {
    const { error: snapshotError } = await supabase.from("asset_prices").insert({
      user_id: user.id,
      asset_id: asset.id,
      date: opening.date,
      close: numericParam(decimalFromCents(opening.valueCents)),
      currency: "EUR",
      source: "manual",
    });
    if (snapshotError) openingErrors.push("snapshot");
  }
  if (openingErrors.length > 0) {
    // All or nothing: an asset without the position the owner typed would show wrong numbers.
    await supabase.from("asset_prices").delete().eq("asset_id", asset.id);
    await supabase.from("investment_transactions").delete().eq("asset_id", asset.id);
    await supabase.from("assets").delete().eq("id", asset.id);
    return { error: "Aktívum sa nepodarilo pridať." };
  }

  // A year of closes right away, so the value and the chart have prices.
  if (priceProvider === "eodhd") await refreshStalePrices(supabase, user.id, todayISO(), asset.id);

  revalidateInvestmentPaths();
  return { error: null };
}

export async function updateAsset(input: UpdateAssetInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateAssetSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data: asset } = await supabase.from("assets").select("kind").eq("id", parsed.data.id).single();
  if (!asset) return { error: "Aktívum sa nenašlo." };
  const { error } = await supabase
    .from("assets")
    .update({
      name: parsed.data.name,
      account_id: parsed.data.accountId,
      broker: asset.kind === "managed" ? parsed.data.broker || null : null,
    })
    .eq("id", parsed.data.id);
  if (error) return { error: "Aktívum sa nepodarilo upraviť." };

  revalidateInvestmentPaths();
  return { error: null };
}

async function setArchived(input: AssetIdInput, archived: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = assetIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("assets").update({ archived }).eq("id", parsed.data.id);
  if (error) return { error: archived ? "Aktívum sa nepodarilo archivovať." : "Aktívum sa nepodarilo obnoviť." };

  revalidateInvestmentPaths();
  return { error: null };
}

/** An asset with history is archived, never deleted (the owner, 25. 11. 2026): it leaves the list, its history stays. */
export async function archiveAsset(input: AssetIdInput): Promise<ActionResult> {
  return setArchived(input, true);
}

export async function unarchiveAsset(input: AssetIdInput): Promise<ActionResult> {
  return setArchived(input, false);
}

/** Only an asset without trades (a typo, a test) — the database refuses otherwise (restrict). Its prices go with it. */
export async function deleteAsset(input: AssetIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = assetIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("assets").delete().eq("id", parsed.data.id);
  if (error) {
    if (error.code === "23503") return { error: "Aktívum má históriu — archivuj ho namiesto zmazania." };
    return { error: "Aktívum sa nepodarilo zmazať." };
  }

  revalidateInvestmentPaths();
  return { error: null };
}

/**
 * A buy, sell, dividend or fee (ETF, stock) or a contribution or withdrawal
 * (managed). A sale may not take more pieces than are held at its date
 * (the owner, 25. 11. 2026). With `accountId` the account transaction (category
 * "Investície") goes in first and is removed again if the trade then fails.
 */
export async function addTrade(input: AddTradeInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = addTradeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { assetId, type, date, feeCents, amountEurCents: eurOverride, accountId, note } = parsed.data;

  const supabase = await createClient();
  const { data: asset } = await supabase
    .from("assets")
    .select("id, symbol, kind, currency, archived")
    .eq("id", assetId)
    .single();
  if (!asset) return { error: "Aktívum sa nenašlo." };
  const managed = asset.kind === "managed";
  if (managed !== (type === "contribution" || type === "withdrawal")) return { error: "Tento typ sa k aktívu nehodí." };

  const pieces = type === "buy" || type === "sell";
  const quantity = pieces ? parseDecimal(parsed.data.quantity!)! : null;
  const amountCents = pieces ? mulToCents(quantity!, parseDecimal(parsed.data.unitPrice!)!) : parsed.data.amountCents!;
  if (amountCents <= 0) return { error: "Suma vyšla nulová — skontroluj kusy a cenu." };

  if (type === "sell") {
    const trades = await existingTrades(supabase, assetId);
    if (!trades) return { error: "Obchody sa nepodarilo načítať." };
    // The new sale comes after everything already entered that day.
    const candidate = { id: "new", type, date, createdAt: "9999", quantity };
    if (firstOversell([...trades, candidate])) {
      return { error: `K ${formatIsoDate(date)} máš len ${formatDecimal(heldQuantity(trades, date))} ks.` };
    }
  }

  const eur = await toEur(asset.currency, date, amountCents, feeCents, eurOverride);
  if (!eur) return { error: "Kurz ECB k dátumu sa nepodarilo načítať — zadaj sumu v EUR ručne." };

  let transactionId: string | null = null;
  if (accountId) {
    const signed = accountAmountCents(type, eur.amountEurCents, eur.feeEurCents);
    const kind = signed > 0 ? "income" : "expense";
    const categoryId = await ensureSystemCategoryId(supabase, user.id, "investments", kind);
    if (!categoryId) return { error: "Transakciu sa nepodarilo zapísať." };
    const { data: transaction } = await supabase
      .from("transactions")
      .insert({
        user_id: user.id,
        account_id: accountId,
        date,
        amount_cents: signed,
        counterparty: asset.symbol.slice(0, 100),
        description: [`${TRADE_LABELS[type]} ${asset.symbol}`, quantity && `${formatDecimal(quantity)} ks`]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 140),
        category_id: categoryId,
        source: "manual",
      })
      .select("id")
      .single();
    if (!transaction) return { error: "Transakciu sa nepodarilo zapísať." };
    transactionId = transaction.id;
  }

  const { error } = await supabase.from("investment_transactions").insert({
    user_id: user.id,
    asset_id: assetId,
    account_id: accountId ?? null,
    type,
    date,
    quantity: quantity === null ? null : numericParam(quantity),
    amount_cents: amountCents,
    fee_cents: feeCents,
    currency: asset.currency,
    amount_eur_cents: eur.amountEurCents,
    fee_eur_cents: eur.feeEurCents,
    transaction_id: transactionId,
    note: note || null,
  });
  if (error) {
    if (transactionId) await supabase.from("transactions").delete().eq("id", transactionId);
    return { error: "Obchod sa nepodarilo zapísať." };
  }

  revalidateInvestmentPaths();
  return { error: null };
}

/** Removes the trade and the account transaction it recorded — but never a buy that a later sale relies on. */
export async function deleteTrade(input: TradeIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = tradeIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: trade } = await supabase
    .from("investment_transactions")
    .select("id, asset_id, type, transaction_id")
    .eq("id", parsed.data.id)
    .single();
  if (!trade) return { error: "Obchod sa nenašiel." };

  if (trade.type === "buy") {
    const trades = await existingTrades(supabase, trade.asset_id);
    if (!trades) return { error: "Obchody sa nepodarilo načítať." };
    if (firstOversell(trades.filter((other) => other.id !== trade.id))) {
      return { error: "Na tento nákup nadväzuje neskorší predaj — zmaž najprv predaj." };
    }
  }

  const { error } = await supabase.from("investment_transactions").delete().eq("id", trade.id);
  if (error) return { error: "Obchod sa nepodarilo zmazať." };

  if (trade.transaction_id) {
    const { error: transactionError } = await supabase.from("transactions").delete().eq("id", trade.transaction_id);
    if (transactionError) return { error: "Obchod je zmazaný, ale transakcia nie — zmaž ju v transakciách." };
  }

  revalidateInvestmentPaths();
  return { error: null };
}

/** A manual close per piece, or a managed portfolio's whole value ("Aktualizovať hodnotu"), at a date. */
export async function setPrice(input: SetPriceInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setPriceSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data: asset } = await supabase.from("assets").select("currency").eq("id", parsed.data.assetId).single();
  if (!asset) return { error: "Aktívum sa nenašlo." };

  const { error } = await supabase.from("asset_prices").upsert(
    {
      user_id: user.id,
      asset_id: parsed.data.assetId,
      date: parsed.data.date,
      close: numericParam(parseDecimal(parsed.data.price)!),
      currency: asset.currency,
      source: "manual",
    },
    { onConflict: "asset_id,user_id,date" },
  );
  if (error) return { error: "Cenu sa nepodarilo uložiť." };

  revalidateInvestmentPaths();
  return { error: null };
}

/** "Obnoviť ceny": the same refresh as opening the page, with the outcome reported. */
export async function refreshPrices(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const supabase = await createClient();
  const result = await refreshStalePrices(supabase, user.id, todayISO());
  revalidateInvestmentPaths();
  return { error: result.error ? PRICE_ERROR_MESSAGES[result.error] : null };
}

/**
 * Prehľad's silent refresh (F7 block J, pattern of CalendarAutoSync): the portfolio card would otherwise show
 * yesterday's close until the investments page is opened. The once-a-day memory makes repeat visits free.
 */
export async function refreshPricesOnOpen(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const result = await refreshStalePrices(await createClient(), user.id, todayISO());
  if (result.updated) revalidateInvestmentPaths();
  return { error: null };
}

/** "Overiť" in the asset form: does EODHD know this symbol, and what was its last close? One call. */
export async function checkEodhdSymbol(input: {
  providerId: string;
}): Promise<{ error: string | null; close?: string; date?: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const providerId = typeof input?.providerId === "string" ? input.providerId.trim().toUpperCase() : "";
  if (!/^[A-Z0-9._-]{1,60}$/.test(providerId)) return { error: PRICE_ERROR_MESSAGES.not_found };

  const today = todayISO();
  try {
    const closes = await fetchEodHistory(providerId, addDaysISO(today, -10), today);
    const last = closes.at(-1);
    if (!last) return { error: PRICE_ERROR_MESSAGES.not_found };
    return { error: null, close: last.close, date: last.date };
  } catch (cause) {
    return { error: PRICE_ERROR_MESSAGES[cause instanceof PriceProviderError ? cause.kind : "unavailable"] };
  }
}

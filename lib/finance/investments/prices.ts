import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  marksCheckedToday,
  priceCheckFrom,
  storedCheckError,
  type PriceCheckError,
} from "@/lib/finance/calc/prices";
import { fetchEodHistory, isEodhdConfigured, PriceProviderError } from "@/lib/finance/prices/eodhd";
import { numericParam } from "@/lib/supabase/numeric";
import type { Database } from "@/lib/types/database";

export type PriceRefreshResult = {
  error: PriceProviderError["kind"] | null;
  /** New closes were stored — the caller revalidates. */
  updated: boolean;
};

/**
 * Brings EODHD assets up to the newest close that can exist (calc/prices.ts),
 * at most once a day per asset (F7 block J; free plan: 20 calls a day): every
 * answer from EODHD — prices, an unknown symbol, a refused key, the daily
 * limit — is remembered in assets.prices_checked_on / price_check_error, so
 * opening Prehľad, the investments page or "Obnoviť ceny" again the same day
 * costs nothing. Only a network failure leaves the day open. Without a key
 * nothing is called (ETFs keep their last or manual price; ECB rates refresh
 * on their own). Upsert on (asset_id, user_id, date) — idempotent.
 */
export async function refreshStalePrices(
  supabase: SupabaseClient<Database>,
  userId: string,
  todayISO: string,
  onlyAssetId?: string,
): Promise<PriceRefreshResult> {
  if (!isEodhdConfigured()) return { error: "not_configured", updated: false };

  let query = supabase
    .from("assets")
    .select("id, provider_id, currency, prices_checked_on")
    .eq("price_provider", "eodhd")
    .eq("archived", false);
  if (onlyAssetId) query = query.eq("id", onlyAssetId);
  const { data: assets, error } = await query;
  if (error || !assets?.length) return { error: null, updated: false };

  const { data: latest } = await supabase
    .from("asset_prices")
    .select("asset_id, date")
    .in(
      "asset_id",
      assets.map((asset) => asset.id),
    )
    .order("date", { ascending: false });
  const latestByAsset = new Map<string, string>();
  for (const row of latest ?? []) if (!latestByAsset.has(row.asset_id)) latestByAsset.set(row.asset_id, row.date);

  const due = assets.flatMap((asset) => {
    const from = priceCheckFrom(
      { latestPriceISO: latestByAsset.get(asset.id) ?? null, checkedOnISO: asset.prices_checked_on },
      todayISO,
    );
    return from && asset.provider_id ? [{ ...asset, providerId: asset.provider_id, from }] : [];
  });

  const remember = async (assetIds: string[], outcome: PriceCheckError | null) => {
    if (!assetIds.length || !marksCheckedToday(outcome)) return;
    await supabase
      .from("assets")
      .update({ prices_checked_on: todayISO, price_check_error: storedCheckError(outcome) })
      .in("id", assetIds);
  };

  let firstError: PriceProviderError["kind"] | null = null;
  let updated = false;
  for (const [index, asset] of due.entries()) {
    try {
      const closes = await fetchEodHistory(asset.providerId, asset.from, todayISO);
      if (closes.length > 0) {
        const { error: upsertError } = await supabase.from("asset_prices").upsert(
          closes.map((close) => ({
            user_id: userId,
            asset_id: asset.id,
            date: close.date,
            close: numericParam(close.close),
            currency: asset.currency,
            source: "eodhd",
          })),
          { onConflict: "asset_id,user_id,date" },
        );
        if (upsertError) throw new PriceProviderError("unavailable");
        updated = true;
      }
      await remember([asset.id], null);
    } catch (cause) {
      const kind = cause instanceof PriceProviderError ? cause.kind : "unavailable";
      firstError ??= kind;
      if (kind === "not_configured") break;
      // The limit and a refused key apply to every symbol: the rest of today's list is done too.
      if (kind === "rate_limited" || kind === "invalid_key") {
        await remember(due.slice(index).map((entry) => entry.id), kind);
        break;
      }
      await remember([asset.id], kind);
    }
  }
  return { error: firstError, updated };
}

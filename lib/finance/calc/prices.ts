import { addDaysISO, parseIsoDateLocal } from "@/lib/dates";

// When to ask EODHD again (F6 A7). The free plan has 20 calls a day, so an
// asset is refreshed only when the last close we hold is older than the
// latest one that can exist: the previous weekday (EOD data lands after the
// close, so not today's).

export const PRICE_HISTORY_DAYS = 365;

export function lastExpectedCloseISO(todayISO: string): string {
  let date = addDaysISO(todayISO, -1);
  for (;;) {
    const weekday = parseIsoDateLocal(date).getDay();
    if (weekday !== 0 && weekday !== 6) return date;
    date = addDaysISO(date, -1);
  }
}

/** null = nothing to fetch; otherwise the first date to fetch (history start for a new asset). */
export function priceFetchFrom(latestPriceISO: string | null, todayISO: string): string | null {
  if (latestPriceISO === null) return addDaysISO(todayISO, -PRICE_HISTORY_DAYS);
  return latestPriceISO < lastExpectedCloseISO(todayISO) ? addDaysISO(latestPriceISO, 1) : null;
}

// Once a day per symbol (F7 block J): a check is remembered in assets.prices_checked_on, whatever it found.

export type PriceCheckError = "not_found" | "invalid_key" | "rate_limited" | "invalid_response" | "unavailable";

/** null = don't call EODHD for this asset today; otherwise the first date to fetch. */
export function priceCheckFrom(
  asset: { latestPriceISO: string | null; checkedOnISO: string | null },
  todayISO: string,
): string | null {
  if (asset.checkedOnISO === todayISO) return null;
  return priceFetchFrom(asset.latestPriceISO, todayISO);
}

/**
 * Whether an outcome uses up today's check. Everything EODHD actually answered does — prices, an unknown symbol,
 * a refused key, the daily limit; only a network failure or a 5xx leaves the day open for another try.
 */
export function marksCheckedToday(error: PriceCheckError | null): boolean {
  return error !== "unavailable";
}

/** What to remember in price_check_error: the lasting reasons only (null after a clean check). */
export function storedCheckError(error: PriceCheckError | null): Exclude<PriceCheckError, "unavailable"> | null {
  return error === null || error === "unavailable" ? null : error;
}

/**
 * The quiet line under the portfolio (Prehľad and Investície) when automatic ETF prices aren't coming —
 * decided from what's stored, never by spending a call. null = nothing to say. Exchange rates (ECB via
 * Frankfurter) don't depend on the key and keep refreshing either way.
 */
export function priceNote(input: {
  configured: boolean;
  assets: { kind: string; priceProvider: string; checkError: string | null }[];
}): string | null {
  const listed = input.assets.filter((asset) => asset.kind === "etf" || asset.kind === "stock");
  if (listed.length === 0) return null;
  if (!input.configured) return "Ceny ETF a akcií sa automaticky neobnovujú (chýba kľúč EODHD). Kurzy mien áno.";
  const automatic = listed.filter((asset) => asset.priceProvider === "eodhd");
  if (automatic.some((asset) => asset.checkError === "invalid_key")) {
    return "Kľúč EODHD nefunguje — ceny ETF a akcií sa neobnovujú. Kurzy mien áno.";
  }
  if (automatic.some((asset) => asset.checkError === "rate_limited")) {
    return "Denný limit EODHD je vyčerpaný — ceny sa obnovia zajtra.";
  }
  return null;
}

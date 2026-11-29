import "server-only";

import { cacheLife } from "next/cache";

import { parseDecimal, type Decimal } from "@/lib/decimal";

// ECB reference rates via Frankfurter (no key; caching allowed). Rates are
// units of the currency per 1 EUR. A date without a fixing (weekend,
// holiday) returns the last working day's rate — Frankfurter does that itself.

type FrankfurterResponse = { date?: string; rates?: Record<string, number> };

async function fetchRates(path: string, currencies: string[]): Promise<{ date: string; rates: Record<string, string> } | null> {
  "use cache";
  cacheLife("days");

  const url = new URL(`https://api.frankfurter.dev/v1/${path}`);
  url.searchParams.set("base", "EUR");
  url.searchParams.set("symbols", currencies.join(","));
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data = (await response.json()) as FrankfurterResponse;
    if (!data.rates || typeof data.date !== "string") return null;
    // Strings across the cache boundary; numbers from JSON become Decimal only via their text.
    const rates: Record<string, string> = {};
    for (const [currency, rate] of Object.entries(data.rates)) rates[currency] = String(rate);
    return { date: data.date, rates };
  } catch {
    return null;
  }
}

function sanitize(currencies: string[]): string[] {
  return [...new Set(currencies.filter((currency) => /^[A-Z]{3}$/.test(currency) && currency !== "EUR"))].sort();
}

/** Latest rate per currency (EUR left out); a currency the call couldn't get is missing from the map. */
export async function getLatestRatesPerEur(currencies: string[]): Promise<Map<string, Decimal>> {
  const wanted = sanitize(currencies);
  const result = new Map<string, Decimal>();
  if (wanted.length === 0) return result;
  const data = await fetchRates("latest", wanted);
  for (const [currency, text] of Object.entries(data?.rates ?? {})) {
    const rate = parseDecimal(text);
    if (rate !== null && rate > 0n) result.set(currency, rate);
  }
  return result;
}

/** The ECB rate for `currency` on `dateISO` (or the last fixing before it); null when unavailable. */
export async function getRatePerEur(currency: string, dateISO: string): Promise<Decimal | null> {
  const [wanted] = sanitize([currency]);
  if (!wanted || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const data = await fetchRates(dateISO, [wanted]);
  const rate = data?.rates[wanted] ? parseDecimal(data.rates[wanted]) : null;
  return rate !== null && rate > 0n ? rate : null;
}

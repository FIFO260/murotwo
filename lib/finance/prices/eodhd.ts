import "server-only";

import { cacheLife } from "next/cache";

import { parseDecimal, type Decimal } from "@/lib/decimal";

// EODHD end-of-day prices (F6 A7; free plan: 20 calls a day, 1 year of EOD
// history, Terms allow storing for private non-commercial use). The key lives
// only in the server env; without it ETFs and stocks are kept with a manual
// price. Fixed host — never a URL from the user. Responses are never logged.

export class PriceProviderError extends Error {
  constructor(
    readonly kind: "not_configured" | "invalid_key" | "not_found" | "rate_limited" | "unavailable" | "invalid_response",
  ) {
    super(kind);
  }
}

export function isEodhdConfigured(): boolean {
  return Boolean(process.env.EODHD_API_KEY);
}

type EodRow = { date?: unknown; close?: unknown };

/**
 * Daily closes for `providerId` ("VWCE.XETRA") between two dates, in the
 * exchange's currency. 'use cache' keyed by the arguments: opening the page
 * again the same day doesn't spend another call (kod/CLAUDE.md convention).
 */
export async function fetchEodHistory(
  providerId: string,
  from: string,
  to: string,
): Promise<{ date: string; close: string }[]> {
  "use cache";
  cacheLife("hours");

  const key = process.env.EODHD_API_KEY;
  if (!key) throw new PriceProviderError("not_configured");
  if (!/^[A-Za-z0-9._-]{1,60}$/.test(providerId)) throw new PriceProviderError("not_found");

  const url = new URL(`https://eodhd.com/api/eod/${encodeURIComponent(providerId)}`);
  url.searchParams.set("api_token", key);
  url.searchParams.set("fmt", "json");
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);

  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch {
    throw new PriceProviderError("unavailable");
  }
  // A wrong or revoked key (F7 J): remembered on the asset, so it's said once instead of tried all day.
  if (response.status === 401 || response.status === 403) throw new PriceProviderError("invalid_key");
  if (response.status === 404) throw new PriceProviderError("not_found");
  if (response.status === 402 || response.status === 429) throw new PriceProviderError("rate_limited");
  if (!response.ok) throw new PriceProviderError("unavailable");

  const rows = (await response.json().catch(() => null)) as EodRow[] | null;
  if (!Array.isArray(rows)) throw new PriceProviderError("invalid_response");
  const closes: { date: string; close: string }[] = [];
  for (const row of rows) {
    if (typeof row.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    const numeric = typeof row.close === "number" || typeof row.close === "string";
    const close: Decimal | null = numeric ? parseDecimal(String(row.close)) : null;
    if (close === null || close <= 0n) continue;
    closes.push({ date: row.date, close: String(row.close) });
  }
  return closes;
}

export const PRICE_ERROR_MESSAGES: Record<PriceProviderError["kind"], string> = {
  not_configured: "Automatické ceny nie sú zapnuté (chýba kľúč EODHD) — zadaj cenu ručne.",
  invalid_key: "Kľúč EODHD nefunguje — ceny ETF sa neobnovujú, kým nebude platný. Zatiaľ ich môžeš zadať ručne.",
  not_found: "EODHD tento symbol nepozná. Skontroluj tvar SYMBOL.BURZA (napr. VWCE.XETRA) alebo zadávaj cenu ručne.",
  rate_limited: "Denný limit EODHD je vyčerpaný — ceny sa obnovia zajtra.",
  unavailable: "EODHD je teraz nedostupné — skúsim to neskôr.",
  invalid_response: "EODHD vrátilo dáta, ktorým nerozumiem.",
};

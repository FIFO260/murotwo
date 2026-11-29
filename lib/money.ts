const formatter = new Intl.NumberFormat("sk-SK", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
});

/** Cents in, formatted sk-SK EUR string out. Never pass a float amount. */
export function formatEurCents(cents: number): string {
  return formatter.format(cents / 100);
}

/**
 * Parses a human-typed amount into cents, tolerant of decimal comma or dot
 * ("12,50" or "12.50") and surrounding whitespace, per the Muro convention.
 * Returns null for anything unparseable rather than throwing — callers
 * surface that as a form validation error.
 */
export function parseEurInputToCents(raw: string): number | null {
  const normalized = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(parseFloat(normalized) * 100);
}

/** Cents → what a person would type into an amount field ("1234,50"), without a float or grouping. */
export function formatCentsForInput(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

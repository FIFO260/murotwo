// Fixed-point decimals on bigint (F6 A7): quantities, unit prices and FX rates
// with 10 decimal places — the same scale as the database's numeric(28, 10).
// Money stays in integer cents; this module only bridges "pieces × price" and
// "amount ÷ rate" into cents without ever going through a float.

export type Decimal = bigint;

export const SCALE_DIGITS = 10;
const SCALE = 10n ** BigInt(SCALE_DIGITS);

/** Rounds n / d half away from zero (d > 0) — the same rule as the money helpers. */
function divRound(n: bigint, d: bigint): bigint {
  const half = d / 2n;
  return n >= 0n ? (n + half) / d : -((-n + half) / d);
}

/**
 * "12,5", "0.3418", "1 234,5" or a database numeric string → Decimal; null when
 * it isn't a number or has more than 10 decimals.
 */
export function parseDecimal(raw: string): Decimal | null {
  const text = raw.replace(/[\s ]/g, "").replace(",", ".");
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(text) ?? /^(-?)()\.(\d+)$/.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  if (fraction.length > SCALE_DIGITS) return null;
  const value = BigInt(whole || "0") * SCALE + BigInt(fraction.padEnd(SCALE_DIGITS, "0") || "0");
  return sign === "-" ? -value : value;
}

export function decimalFromCents(cents: number): Decimal {
  return BigInt(cents) * (SCALE / 100n);
}

/** For the database and for display: no trailing zeros, "." as the separator. */
export function decimalToString(value: Decimal): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / SCALE;
  const fraction = (abs % SCALE).toString().padStart(SCALE_DIGITS, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** Slovak display ("42,315", "1 234,5"), at most `maxFractionDigits` decimals, rounded. */
export function formatDecimal(value: Decimal, maxFractionDigits = 4): string {
  const step = 10n ** BigInt(SCALE_DIGITS - maxFractionDigits);
  const rounded = divRound(value, step) * step;
  const [whole, fraction = ""] = decimalToString(rounded).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return fraction ? `${grouped},${fraction}` : grouped;
}

/** quantity × unit price (both Decimal, price in currency units) → cents, rounded. */
export function mulToCents(quantity: Decimal, unitPrice: Decimal): number {
  return Number(divRound(quantity * unitPrice * 100n, SCALE * SCALE));
}

/** cents ÷ rate (units of the foreign currency per 1 EUR) → EUR cents, rounded. */
export function convertToEurCents(cents: number, ratePerEur: Decimal): number {
  if (ratePerEur <= 0n) throw new Error("FX rate must be positive");
  return Number(divRound(BigInt(cents) * SCALE, ratePerEur));
}

/** cents × part ÷ whole, rounded — the cost share of a partial sale. */
export function proportionalCents(cents: number, part: Decimal, whole: Decimal): number {
  if (whole <= 0n) throw new Error("whole must be positive");
  return Number(divRound(BigInt(cents) * part, whole));
}

/** total cents ÷ quantity → price per piece as Decimal (currency units). */
export function unitPriceFromCents(cents: number, quantity: Decimal): Decimal {
  if (quantity <= 0n) throw new Error("quantity must be positive");
  return divRound(BigInt(cents) * SCALE * SCALE, quantity * 100n);
}

/** A money amount held as Decimal (currency units) → cents, rounded. */
export function decimalToCents(value: Decimal): number {
  return Number(divRound(value * 100n, SCALE));
}

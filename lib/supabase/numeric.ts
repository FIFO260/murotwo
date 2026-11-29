import { decimalToString, type Decimal } from "@/lib/decimal";

/**
 * A numeric(28, 10) value for an insert/update: sent as its exact decimal
 * text, which PostgREST casts to numeric — never through a float. The
 * generated types call numeric columns `number`, hence the cast.
 * Reading goes the other way: select `column::text` and parseDecimal it.
 */
export function numericParam(value: Decimal | string): number {
  return (typeof value === "string" ? value : decimalToString(value)) as unknown as number;
}

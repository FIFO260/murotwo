/**
 * CSV for Slovak Excel (plan F7 §5): UTF-8 with a BOM (else Excel guesses the
 * encoding and breaks diacritics), ';' between fields (',' is the decimal
 * separator in sk-SK), CRLF line ends, RFC 4180 quoting.
 *
 * CSV injection: a text cell starting with = + - @ tab or CR would run as a
 * formula when opened, so it gets a leading apostrophe. Number cells are left
 * alone — a negative amount must stay a number.
 */

export type CsvCell = { text: string } | { number: string } | null;

export const text = (value: string | null | undefined): CsvCell => (value == null ? null : { text: value });

/** Integer cents as a plain number, and the euro amount as "-12,50" — both typed as numbers, not text. */
export const integer = (value: number | null | undefined): CsvCell =>
  value == null ? null : { number: String(value) };

export function euros(cents: number | null | undefined): CsvCell {
  if (cents == null) return null;
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return { number: `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}` };
}

/** numeric(28,10) arrives as text ("12.5000000000"): comma decimal, trailing zeros dropped. */
export function decimal(value: string | null | undefined): CsvCell {
  if (value == null) return null;
  if (!/^-?\d+(\.\d+)?$/.test(value)) return { text: value };
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return { number: trimmed ? `${whole},${trimmed}` : whole };
}

export const yesNo = (value: boolean | null | undefined): CsvCell =>
  value == null ? null : { text: value ? "áno" : "nie" };

const FORMULA_START = /^[=+\-@\t\r]/;

function field(cell: CsvCell): string {
  if (cell === null) return "";
  const raw = "number" in cell ? cell.number : FORMULA_START.test(cell.text) ? `'${cell.text}` : cell.text;
  return /[";\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map((header) => field({ text: header })), ...rows.map((row) => row.map(field))];
  return `﻿${lines.map((line) => line.join(";")).join("\r\n")}\r\n`;
}

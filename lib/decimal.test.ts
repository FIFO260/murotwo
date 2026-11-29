import { describe, expect, it } from "vitest";

import {
  convertToEurCents,
  decimalFromCents,
  decimalToString,
  formatDecimal,
  mulToCents,
  parseDecimal,
  proportionalCents,
  unitPriceFromCents,
} from "@/lib/decimal";

const d = (text: string) => parseDecimal(text)!;

describe("parseDecimal / decimalToString", () => {
  it("accepts comma, dot, spaces and database numerics", () => {
    expect(decimalToString(d("12,5"))).toBe("12.5");
    expect(decimalToString(d("0.3418"))).toBe("0.3418");
    expect(decimalToString(d("1 234,5"))).toBe("1234.5");
    expect(decimalToString(d("42.3150000000"))).toBe("42.315");
    expect(decimalToString(d(",5"))).toBe("0.5");
    expect(decimalToString(d("-3"))).toBe("-3");
  });

  it("rejects text and more than 10 decimals", () => {
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("1,2,3")).toBeNull();
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("0.12345678901")).toBeNull();
  });

  it("never loses precision where a float would", () => {
    expect(decimalToString(d("0.1") + d("0.2"))).toBe("0.3");
    expect(decimalToString(d("123456789012345678.0123456789"))).toBe("123456789012345678.0123456789");
  });
});

describe("arithmetic into cents", () => {
  it("multiplies pieces by price, rounding half away from zero", () => {
    expect(mulToCents(d("42.315"), d("138.26"))).toBe(585047); // 5 850,4719
    expect(mulToCents(d("0.5"), d("0.01"))).toBe(1); // 0,005 → 0,01
    expect(mulToCents(d("3"), decimalFromCents(46830))).toBe(140490);
  });

  it("converts a foreign amount to EUR by the rate per EUR", () => {
    expect(convertToEurCents(140490, d("1.056"))).toBe(133040); // 1 330,397…
    expect(() => convertToEurCents(100, 0n)).toThrow();
  });

  it("splits cost proportionally for a partial sale", () => {
    expect(proportionalCents(100000, d("1"), d("3"))).toBe(33333);
    expect(proportionalCents(100000, d("3"), d("3"))).toBe(100000);
  });

  it("derives the unit price from a total", () => {
    expect(decimalToString(unitPriceFromCents(37080 * 3, d("3")))).toBe("370.8");
  });
});

describe("formatDecimal", () => {
  it("groups thousands and uses a comma", () => {
    expect(formatDecimal(d("1234.56789"))).toBe("1 234,5679");
    expect(formatDecimal(d("60"))).toBe("60");
    expect(formatDecimal(d("42.315"))).toBe("42,315");
  });
});

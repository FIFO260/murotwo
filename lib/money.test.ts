import { describe, expect, it } from "vitest";

import { formatCentsForInput, formatEurCents, parseEurInputToCents } from "@/lib/money";

// Intl.NumberFormat("sk-SK", ...) uses U+00A0 (NBSP) as both the group
// separator and before the currency symbol, not a regular space — a plain
// " " in an expectation looks identical but never matches.
const NBSP = " ";

describe("formatEurCents", () => {
  it("formats cents as sk-SK EUR", () => {
    expect(formatEurCents(123456)).toBe(`1${NBSP}234,56${NBSP}€`);
  });

  it("formats zero", () => {
    expect(formatEurCents(0)).toBe(`0,00${NBSP}€`);
  });

  it("formats negative amounts", () => {
    expect(formatEurCents(-2490)).toBe(`-24,90${NBSP}€`);
  });
});

describe("parseEurInputToCents", () => {
  it("parses a decimal-comma amount", () => {
    expect(parseEurInputToCents("12,50")).toBe(1250);
  });

  it("parses a decimal-dot amount", () => {
    expect(parseEurInputToCents("12.50")).toBe(1250);
  });

  it("parses a whole-euro amount with no decimals", () => {
    expect(parseEurInputToCents("650")).toBe(65000);
  });

  it("tolerates surrounding whitespace", () => {
    expect(parseEurInputToCents("  24,90  ")).toBe(2490);
  });

  it("parses negative amounts", () => {
    expect(parseEurInputToCents("-5,00")).toBe(-500);
  });

  it("returns null for non-numeric input", () => {
    expect(parseEurInputToCents("dvanásť")).toBeNull();
  });

  it("returns null for more than two decimal places", () => {
    expect(parseEurInputToCents("12,505")).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(parseEurInputToCents("")).toBeNull();
  });
});

describe("formatCentsForInput", () => {
  it("writes cents the way they're typed back, round-tripping through the parser", () => {
    expect(formatCentsForInput(10000)).toBe("100,00");
    expect(formatCentsForInput(123450)).toBe("1234,50");
    expect(formatCentsForInput(5)).toBe("0,05");
    expect(formatCentsForInput(-250)).toBe("-2,50");
    expect(parseEurInputToCents(formatCentsForInput(98765))).toBe(98765);
  });
});

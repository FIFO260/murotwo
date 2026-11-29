import { describe, expect, it } from "vitest";

import { decimal, euros, integer, text, toCsv, yesNo } from "@/lib/export/csv";

describe("toCsv", () => {
  it("starts with a BOM, separates with ';' and ends lines with CRLF", () => {
    expect(toCsv(["Dátum", "Popis"], [[text("2026-11-28"), text("Lidl")]])).toBe(
      "﻿Dátum;Popis\r\n2026-11-28;Lidl\r\n",
    );
  });

  it("quotes fields with ';', quotes or line breaks, doubling the quotes", () => {
    const csv = toCsv(["a"], [[text('Pizza; "Napoli"\nveľká')]]);
    expect(csv).toContain('"Pizza; ""Napoli""\nveľká"');
  });

  it("defuses formulas in text cells, but leaves negative numbers alone", () => {
    const csv = toCsv(["a", "b", "c", "d", "e"], [
      [text("=HYPERLINK(\"x\")"), text("+1"), text("-zľava"), text("@SUM(A1)"), euros(-1250)],
    ]);
    expect(csv.split("\r\n")[1]).toBe(`"'=HYPERLINK(""x"")";'+1;'-zľava;'@SUM(A1);-12,50`);
  });

  it("guards a leading tab and carriage return too", () => {
    expect(toCsv(["a"], [[text("\tx")]]).split("\r\n")[1]).toBe("'\tx");
    expect(toCsv(["a"], [[text("\rx")]])).toContain(`"'\rx"`);
  });

  it("writes empty cells for null", () => {
    expect(toCsv(["a", "b"], [[null, text("x")]]).split("\r\n")[1]).toBe(";x");
  });
});

describe("cell helpers", () => {
  it("formats euros from cents exactly, without floats", () => {
    expect(euros(1250)).toEqual({ number: "12,50" });
    expect(euros(-5)).toEqual({ number: "-0,05" });
    expect(euros(123456789012)).toEqual({ number: "1234567890,12" });
    expect(euros(null)).toBeNull();
  });

  it("keeps cents as a plain integer", () => {
    expect(integer(-1250)).toEqual({ number: "-1250" });
  });

  it("turns numeric text into a comma decimal without trailing zeros", () => {
    expect(decimal("12.5000000000")).toEqual({ number: "12,5" });
    expect(decimal("3.0000000000")).toEqual({ number: "3" });
    expect(decimal("-0.1234567891")).toEqual({ number: "-0,1234567891" });
  });

  it("says áno / nie", () => {
    expect(yesNo(true)).toEqual({ text: "áno" });
    expect(yesNo(false)).toEqual({ text: "nie" });
  });
});

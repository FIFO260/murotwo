import { describe, expect, it } from "vitest";

import { formatBytes, formatIsoDate, formatMonthLabel, formatPercentChange, formatTemperatureC } from "@/lib/format";

describe("formatPercentChange", () => {
  it("formats a positive change with a leading plus and sk-SK decimal comma", () => {
    expect(formatPercentChange(3.4)).toBe("+3,4 %");
  });

  it("formats a negative change with the minus sign", () => {
    expect(formatPercentChange(-1.2)).toBe("-1,2 %");
  });

  it("rounds to one decimal place", () => {
    expect(formatPercentChange(2.34)).toBe("+2,3 %");
  });

  it("shows no sign for exactly zero", () => {
    expect(formatPercentChange(0)).toBe("0,0 %");
  });
});

describe("formatTemperatureC", () => {
  it("adds a space before the degree unit", () => {
    expect(formatTemperatureC(5)).toBe("5 °C");
  });

  it("rounds to a whole degree", () => {
    expect(formatTemperatureC(5.6)).toBe("6 °C");
  });

  it("formats negative temperatures with a minus sign", () => {
    expect(formatTemperatureC(-3)).toBe("-3 °C");
  });
});

describe("formatIsoDate", () => {
  it("formats a plain calendar date as sk-SK d. m. yyyy", () => {
    expect(formatIsoDate("2026-03-05")).toBe("5. 3. 2026");
  });

  it("does not shift the day like Date.parse(dateOnlyString) would", () => {
    // new Date("2026-03-01") parses as UTC midnight, which reads back as
    // the last day of February in any timezone west of UTC — the
    // y/m/d split avoids that entirely.
    expect(formatIsoDate("2026-03-01")).toBe("1. 3. 2026");
  });
});

describe("formatMonthLabel", () => {
  it("formats a first-of-month date as a capitalized sk-SK month and year", () => {
    expect(formatMonthLabel("2026-05-01")).toBe("Máj 2026");
  });
});


describe("formatBytes", () => {
  it("shows kB under a megabyte and MB with one decimal above", () => {
    expect(formatBytes(180_000)).toBe("176 kB");
    expect(formatBytes(200)).toBe("1 kB");
    expect(formatBytes(4_100_000)).toBe("3,9 MB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
  });
});

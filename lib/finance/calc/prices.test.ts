import { describe, expect, it } from "vitest";

import {
  lastExpectedCloseISO,
  marksCheckedToday,
  priceCheckFrom,
  priceFetchFrom,
  priceNote,
  storedCheckError,
} from "@/lib/finance/calc/prices";

describe("lastExpectedCloseISO", () => {
  it("is the previous weekday", () => {
    expect(lastExpectedCloseISO("2026-11-25")).toBe("2026-11-24"); // Wed → Tue
    expect(lastExpectedCloseISO("2026-11-23")).toBe("2026-11-20"); // Mon → Fri
    expect(lastExpectedCloseISO("2026-11-22")).toBe("2026-11-20"); // Sun → Fri
  });
});

describe("priceFetchFrom", () => {
  it("backfills a year for an asset without prices", () => {
    expect(priceFetchFrom(null, "2026-11-25")).toBe("2025-11-25");
  });

  it("fetches from the day after the last close only when a newer one can exist", () => {
    expect(priceFetchFrom("2026-11-20", "2026-11-25")).toBe("2026-11-21");
    expect(priceFetchFrom("2026-11-24", "2026-11-25")).toBeNull();
    expect(priceFetchFrom("2026-11-20", "2026-11-23")).toBeNull(); // Monday: Friday's close is the newest
  });
});

describe("priceCheckFrom (once a day per symbol)", () => {
  it("never calls twice on the same day, even when a close is still missing (exchange holiday)", () => {
    expect(priceCheckFrom({ latestPriceISO: "2026-11-20", checkedOnISO: "2026-11-25" }, "2026-11-25")).toBeNull();
  });

  it("checks again the next day, from the day after the last close", () => {
    expect(priceCheckFrom({ latestPriceISO: "2026-11-20", checkedOnISO: "2026-11-24" }, "2026-11-25")).toBe(
      "2026-11-21",
    );
  });

  it("doesn't call when the newest possible close is already stored", () => {
    expect(priceCheckFrom({ latestPriceISO: "2026-11-24", checkedOnISO: null }, "2026-11-25")).toBeNull();
  });

  it("backfills a year for a new asset", () => {
    expect(priceCheckFrom({ latestPriceISO: null, checkedOnISO: null }, "2026-11-25")).toBe("2025-11-25");
  });
});

describe("marksCheckedToday / storedCheckError", () => {
  it("uses up the day for every answer from EODHD, not for a network failure", () => {
    for (const error of [null, "not_found", "invalid_key", "rate_limited", "invalid_response"] as const) {
      expect(marksCheckedToday(error), String(error)).toBe(true);
    }
    expect(marksCheckedToday("unavailable")).toBe(false);
  });

  it("remembers lasting errors only", () => {
    expect(storedCheckError("invalid_key")).toBe("invalid_key");
    expect(storedCheckError("unavailable")).toBeNull();
    expect(storedCheckError(null)).toBeNull();
  });
});

describe("priceNote", () => {
  const etf = (checkError: string | null = null, priceProvider = "eodhd") => ({ kind: "etf", priceProvider, checkError });

  it("says nothing without ETFs or stocks, or when everything works", () => {
    expect(priceNote({ configured: false, assets: [{ kind: "managed", priceProvider: "manual", checkError: null }] })).toBeNull();
    expect(priceNote({ configured: true, assets: [etf()] })).toBeNull();
  });

  it("notes a missing key quietly, and that exchange rates still refresh", () => {
    expect(priceNote({ configured: false, assets: [etf(null, "manual")] })).toMatch(/chýba kľúč EODHD\). Kurzy mien áno/);
  });

  it("names a refused key before the daily limit", () => {
    expect(priceNote({ configured: true, assets: [etf("rate_limited"), etf("invalid_key")] })).toMatch(/Kľúč EODHD nefunguje/);
    expect(priceNote({ configured: true, assets: [etf("rate_limited")] })).toMatch(/limit/);
  });

  it("ignores a manual asset's leftovers and a single unknown symbol", () => {
    expect(priceNote({ configured: true, assets: [etf("invalid_key", "manual"), etf("not_found")] })).toBeNull();
  });
});

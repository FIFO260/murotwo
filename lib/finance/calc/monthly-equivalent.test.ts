import { describe, expect, it } from "vitest";

import { monthlyEquivalentCents } from "@/lib/finance/calc/monthly-equivalent";

describe("monthlyEquivalentCents", () => {
  it("passes a plain monthly amount through unchanged", () => {
    expect(monthlyEquivalentCents(65000, "FREQ=MONTHLY;BYMONTHDAY=1")).toBe(65000);
  });

  it("divides a yearly amount by 12", () => {
    expect(monthlyEquivalentCents(12000, "FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1")).toBeCloseTo(1000, 5);
  });

  it("converts a weekly amount using 52/12 weeks per month", () => {
    expect(monthlyEquivalentCents(1000, "FREQ=WEEKLY;BYDAY=MO")).toBeCloseTo((1000 * 52) / 12, 5);
  });

  it("accounts for an interval greater than 1", () => {
    // Every 2 months.
    expect(monthlyEquivalentCents(10000, "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1")).toBe(5000);
  });

  it("falls back to the raw amount for an unparseable rule", () => {
    expect(monthlyEquivalentCents(5000, "not a valid rrule")).toBe(5000);
  });
});

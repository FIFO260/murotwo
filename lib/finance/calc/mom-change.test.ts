import { describe, expect, it } from "vitest";

import { percentChange } from "@/lib/finance/calc/mom-change";

describe("percentChange", () => {
  it("is 0% when both months are zero", () => {
    expect(percentChange(0, 0)).toBe(0);
  });

  it("is 100% when going from zero to any positive amount", () => {
    expect(percentChange(0, 500)).toBe(100);
  });

  it("computes the usual relative change otherwise", () => {
    expect(percentChange(1000, 1200)).toBe(20);
    expect(percentChange(1000, 800)).toBe(-20);
  });

  it("handles a drop to zero", () => {
    expect(percentChange(1000, 0)).toBe(-100);
  });
});

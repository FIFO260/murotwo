import { describe, expect, it } from "vitest";

import { keyboardInset } from "@/lib/hooks/keyboard-inset";

describe("keyboardInset", () => {
  it("is 0 without a keyboard", () => {
    expect(keyboardInset(844, 844, 0)).toBe(0);
  });

  it("is the part below the visual viewport when the keyboard is up", () => {
    // iPhone 14: 844 px layout viewport, keyboard + accessory bar ~336 px.
    expect(keyboardInset(844, 508, 0)).toBe(336);
  });

  it("accounts for the page being scrolled under the keyboard", () => {
    expect(keyboardInset(844, 508, 120)).toBe(216);
  });

  it("never goes negative (pinch zoom can make the visual viewport taller than the gap)", () => {
    expect(keyboardInset(844, 900, 0)).toBe(0);
    expect(keyboardInset(844, 507.6, 0)).toBe(336);
  });
});

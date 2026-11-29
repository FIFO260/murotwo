import { describe, expect, it } from "vitest";

import {
  adjustForReadability,
  BRIGHTEST_GLASS,
  checkReadability,
  contrastRatio,
  customThemeTokens,
  formatRatio,
  hexToRgb,
  isReadable,
  normalizeHex,
  REFERENCE_GLASS,
} from "@/lib/theme/custom-colors";
import { THEME_ACCENTS } from "@/lib/theme/themes";

describe("normalizeHex", () => {
  it("accepts #rrggbb, rrggbb and #rgb, lower-cases", () => {
    expect(normalizeHex("#7C5CFF")).toBe("#7c5cff");
    expect(normalizeHex(" 7c5cff ")).toBe("#7c5cff");
    expect(normalizeHex("#abc")).toBe("#aabbcc");
  });

  it("rejects anything else", () => {
    for (const bad of ["", "#12345", "#gggggg", "red", "#7c5cff00"]) expect(normalizeHex(bad)).toBeNull();
  });
});

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio(hexToRgb("#000000"), hexToRgb("#ffffff"))).toBeCloseTo(21, 5);
    expect(contrastRatio(hexToRgb("#777777"), hexToRgb("#ffffff"))).toBeCloseTo(4.48, 2);
  });

  it("checks against the glass ceiling, which today's brightest video spot still exceeds (block A)", () => {
    expect(REFERENCE_GLASS).toEqual({ r: 44, g: 44, b: 48 });
    expect(BRIGHTEST_GLASS.r).toBeGreaterThan(REFERENCE_GLASS.r);
  });
});

describe("checkReadability", () => {
  it("passes every built-in theme pair (the rules are no stricter than what ships)", () => {
    for (const [primary, secondary] of Object.values(THEME_ACCENTS)) {
      expect(checkReadability(primary, secondary).filter((c) => !c.passes)).toEqual([]);
    }
  });

  it("fails a dark primary and a dark secondary on glass (white button text still reads)", () => {
    const failed = checkReadability("#1e1b4b", "#3f1d38").filter((c) => !c.passes).map((c) => c.id);
    expect(failed).toEqual(["primary-on-glass", "secondary-on-glass"]);
  });
});

describe("adjustForReadability", () => {
  it("leaves a readable pair untouched", () => {
    expect(adjustForReadability("#7c5cff", "#c6f432")).toEqual({ primary: "#7c5cff", secondary: "#c6f432" });
  });

  it("lightens a dark pair just enough, keeping the hue", () => {
    const { primary, secondary } = adjustForReadability("#1e1b4b", "#3f1d38");
    expect(isReadable(primary, secondary)).toBe(true);
    // Barely over the line, not pushed to white.
    expect(checkReadability(primary, secondary).find((c) => c.id === "secondary-on-glass")!.ratio).toBeLessThan(3.2);
    const before = hexToRgb("#1e1b4b");
    const after = hexToRgb(primary);
    expect(after.b).toBeGreaterThan(after.r); // still indigo
    expect(after.b).toBeGreaterThan(before.b);
  });

  it("fixes only the colour that fails", () => {
    expect(adjustForReadability("#7c5cff", "#3f1d38").primary).toBe("#7c5cff");
  });
});

describe("customThemeTokens", () => {
  it("derives foreground, hover, soft, ring and chart tokens", () => {
    const tokens = customThemeTokens("#7c5cff", "#c6f432");
    expect(tokens).toMatchObject({
      "--accent": "#7c5cff",
      "--accent-contrast": "#c6f432",
      "--accent-foreground": "#0a0a10",
      "--accent-soft": "rgba(124, 92, 255, 0.16)",
      "--focus-ring": "#7c5cff",
      "--chart-1": "#7c5cff",
      "--chart-2": "#c6f432",
    });
    // Hover is a touch lighter than the accent itself.
    expect(contrastRatio(hexToRgb(tokens["--accent-hover"]), hexToRgb("#000000"))).toBeGreaterThan(
      contrastRatio(hexToRgb("#7c5cff"), hexToRgb("#000000")),
    );
  });

  it("uses white text on a primary where dark text would not read", () => {
    expect(customThemeTokens("#0000aa", "#c6f432")["--accent-foreground"]).toBe("#ffffff");
  });
});

describe("formatRatio", () => {
  it("rounds down, so a failing ratio never shows the threshold", () => {
    expect(formatRatio(2.996)).toBe("2,9");
    expect(formatRatio(3)).toBe("3,0");
    expect(formatRatio(16.04)).toBe("16,0");
  });
});

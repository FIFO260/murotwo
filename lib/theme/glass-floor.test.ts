import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  BUILT_IN_BRIGHTEST_SPOT,
  BUILT_IN_SCRIM_PCT,
  GLASS_CEILING,
  glassOver,
  luminance,
  minScrimPctFor,
} from "@/lib/theme/glass-floor";

const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };

describe("minScrimPctFor", () => {
  it("needs only the minimum over a dark background", () => {
    expect(minScrimPctFor(BLACK)).toBe(20);
    expect(minScrimPctFor({ r: 60, g: 60, b: 60 })).toBe(20);
  });

  it("stays within the 80 % cap even for pure white", () => {
    expect(minScrimPctFor(WHITE)).toBe(75);
  });

  it("keeps glass at or under the ceiling at the returned scrim, and not one step below", () => {
    for (const spot of [WHITE, { r: 216, g: 224, b: 241 }, { r: 250, g: 200, b: 120 }, { r: 140, g: 160, b: 150 }]) {
      const pct = minScrimPctFor(spot);
      expect(luminance(glassOver(spot, pct / 100))).toBeLessThanOrEqual(luminance(GLASS_CEILING));
      if (pct > 20) {
        expect(luminance(glassOver(spot, (pct - 5) / 100))).toBeGreaterThan(luminance(GLASS_CEILING));
      }
    }
  });

  it("asks more of the built-in video's brightest spot than the old 45 % (block A brought it under)", () => {
    expect(minScrimPctFor({ r: 216, g: 224, b: 241 })).toBeGreaterThan(45);
  });
});

describe("built-in video under the floor (F7 block A)", () => {
  it("its scrim meets the floor for its strictest measured spot", () => {
    expect(BUILT_IN_SCRIM_PCT).toBeGreaterThanOrEqual(minScrimPctFor(BUILT_IN_BRIGHTEST_SPOT));
    expect(luminance(glassOver(BUILT_IN_BRIGHTEST_SPOT, BUILT_IN_SCRIM_PCT / 100))).toBeLessThanOrEqual(
      luminance(GLASS_CEILING),
    );
  });

  it("globals.css paints exactly that scrim", () => {
    const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
    expect(css).toContain(`--scrim-opacity: ${BUILT_IN_SCRIM_PCT / 100};`);
  });
});

/**
 * The structural readability guarantee (the owner, 28. 11. 2026): no glass surface
 * may ever be brighter than GLASS_CEILING, whatever sits behind it — built-in
 * video, an uploaded photo or video. Accent colours (built-in and custom) are
 * checked against this ceiling, so the checks hold for any background.
 *
 * The ceiling is enforced by a minimum scrim per background: from the
 * background's brightest (blurred) spot, `minScrimPctFor` gives the smallest
 * scrim that keeps the most transparent glass level under the ceiling.
 * Uploads store it as backgrounds.min_scrim_pct (M9, scrim_pct >= it); the
 * built-in video is brought under it in block A.
 */

export type Rgb = { r: number; g: number; b: number };

/** Glass fill and the most transparent level (--glass-subtle-bg in globals.css). */
export const GLASS_FILL: Rgb = { r: 10, g: 10, b: 16 };
export const MOST_TRANSPARENT_GLASS_ALPHA = 0.45;

/**
 * The brightest a glass surface may be. Chosen so every built-in pair keeps
 * ≥ 3 : 1 with margin (Ink Violet, the tightest, 3.2 : 1); a custom pair must
 * meet the same bar against it.
 */
export const GLASS_CEILING: Rgb = { r: 44, g: 44, b: 48 };

export const SCRIM_PCT_MIN = 20;
export const SCRIM_PCT_MAX = 80;
const SCRIM_STEP = 5;

function channelToLinear(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

/** Black scrim at `scrim` (0–1) over the spot, then the most transparent glass level over that. */
export function glassOver(spot: Rgb, scrim: number): Rgb {
  const under = (v: number) => v * (1 - scrim);
  const glass = (fill: number, v: number) =>
    fill * MOST_TRANSPARENT_GLASS_ALPHA + under(v) * (1 - MOST_TRANSPARENT_GLASS_ALPHA);
  return { r: glass(GLASS_FILL.r, spot.r), g: glass(GLASS_FILL.g, spot.g), b: glass(GLASS_FILL.b, spot.b) };
}

/**
 * Smallest scrim (percent, in steps of 5, 20–80) that keeps glass over
 * `brightestSpot` at or under the ceiling. Even pure white needs 75 %, so the
 * 80 % cap is never the limiting factor.
 */
export function minScrimPctFor(brightestSpot: Rgb): number {
  const ceiling = luminance(GLASS_CEILING);
  for (let pct = SCRIM_PCT_MIN; pct <= SCRIM_PCT_MAX; pct += SCRIM_STEP) {
    if (luminance(glassOver(brightestSpot, pct / 100)) <= ceiling) return pct;
  }
  return SCRIM_PCT_MAX;
}

/**
 * The built-in video (public/videos/ink-violet-720-v1.mp4) measured the strict way (block A, 28. 11. 2026): every
 * frame at 8 fps (1369 frames), each scaled to the same 64 px width the upload check uses
 * (scripts/measure-built-in-background.mts, ffmpeg). Its brightest blurred spot is pure white (at 1:30.6) — the
 * poster alone peaks at rgb(165,191,244).
 */
export const BUILT_IN_BRIGHTEST_SPOT: Rgb = { r: 255, g: 255, b: 255 };

/**
 * The built-in video's scrim (--scrim-opacity in globals.css, kept equal by a test): the floor for its brightest
 * spot. Was 45 % — glass over that white frame came out rgb(82,82,84), far above the ceiling.
 */
export const BUILT_IN_SCRIM_PCT = 75;

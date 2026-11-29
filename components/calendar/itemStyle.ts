import type { CSSProperties } from "react";

import { TINT_UNDERLAY, TINT_UNDERLAY_STACKED } from "@/lib/calendar/colors";

/**
 * Event colour shows as a low-alpha tint behind neutral white text (blocks,
 * all-day bars) or as a small dot (compact rows) — never as coloured text
 * (Same-Hue-On-Itself Trap) and never as a thick coloured side border. The
 * tint sits on a dark underlay (contrast, see lib/calendar/colors.ts) and
 * has no blur of its own: items live inside the calendar's glass card.
 */
export function tintStyle(color: string, strength = 30, stacked = false): CSSProperties {
  const tint = `color-mix(in srgb, ${color} ${strength}%, transparent)`;
  return {
    backgroundColor: stacked ? TINT_UNDERLAY_STACKED : TINT_UNDERLAY,
    backgroundImage: `linear-gradient(${tint}, ${tint})`,
  };
}

export function dotStyle(color: string): CSSProperties {
  return { backgroundColor: color };
}

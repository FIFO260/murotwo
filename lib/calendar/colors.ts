/**
 * Own-event palette — fixed across all 4 themes, because an event's colour
 * is the user's own label (like a Google calendar colour), not decoration
 * that should follow the theme accent. Stored in `events.color` as the key,
 * so the hex values can be retuned without a migration. Used only as an
 * identification stripe/dot next to neutral text (Same-Hue-On-Itself Trap).
 *
 * Contrast (measured 17. 11. 2026, the DESIGN.md method — each theme's
 * brightest backdrop point → scrim 0.45 → `glass` card → TINT_UNDERLAY →
 * tint at 30/34 %): white and text-secondary on every tint ≥ 4.79:1 in all
 * 4 themes (worst: yellow over the ink-violet video); every dot ≥ 3.12:1
 * against the card (non-text minimum 3:1). Teal replaced lime in A7 review:
 * lime tinted read as muddy olive; teal is ΔE76 ≥ 28 from green and cyan.
 */
export const EVENT_COLORS = {
  violet: { label: "Fialová", hex: "#8b7bff" },
  blue: { label: "Modrá", hex: "#5aa9ff" },
  cyan: { label: "Azúrová", hex: "#38d4f0" },
  green: { label: "Zelená", hex: "#34d399" },
  teal: { label: "Modrozelená", hex: "#12a594" },
  yellow: { label: "Žltá", hex: "#fbbf24" },
  orange: { label: "Oranžová", hex: "#fb923c" },
  pink: { label: "Ružová", hex: "#ff95a8" },
} as const;

export type EventColorKey = keyof typeof EVENT_COLORS;

export const EVENT_COLOR_KEYS = Object.keys(EVENT_COLORS) as EventColorKey[];

/**
 * Dark glass laid under every tint — without it light tints (cyan, green,
 * yellow) fell to ~4.1:1 under white text over the brightest video frame.
 * Stacked (overlapping) time-grid blocks use the near-opaque variant so the
 * block underneath never shows through their text.
 */
export const TINT_UNDERLAY = "rgb(10 10 16 / 0.35)";
export const TINT_UNDERLAY_STACKED = "rgb(10 10 16 / 0.88)";

/**
 * Events with no colour of their own. Not the theme accent: that matched a
 * palette swatch in 3 of 4 themes (violet, cyan, orange — A17 critique), so
 * "default" and "picked" events looked alike and changed with the theme.
 * Fuchsia is ΔE76 ≥ 30 from every swatch and 75 from the task grey.
 */
export const DEFAULT_OWN_EVENT_COLOR = "#e879f9";
export const DEFAULT_OWN_EVENT_LABEL = "Predvolená";
/**
 * Tasks are neutral grey + a checkbox icon, never a hue: the theme's second
 * accent (lime/lilac…) made a task marker look like just another event in a
 * shape review (A7), and a task is a different kind of thing, not a colour.
 */
export const TASK_LAYER_COLOR = "rgb(255 255 255 / 0.6)";

/**
 * "Zdravie" layer (F8): check-up appointments, always teal. Teal is also a
 * pickable event colour, so these items carry a stethoscope icon as well —
 * colour is never the only signal. Measured 29. 11. 2026 over GLASS_CEILING:
 * dot 4.53:1, white on the tint 9.47:1; ΔE76 28 from the positive green.
 */
export const HEALTH_LAYER_COLOR = "#12a594";

export function isEventColorKey(value: string): value is EventColorKey {
  return Object.hasOwn(EVENT_COLORS, value);
}

/** CSS colour for an own event's stored colour key (unknown/null → the default fuchsia). */
export function resolveOwnEventColor(key: string | null): string {
  return key && isEventColorKey(key) ? EVENT_COLORS[key].hex : DEFAULT_OWN_EVENT_COLOR;
}

/** External calendars with neither an own colour nor a usable provider colour. */
export const DEFAULT_EXTERNAL_CALENDAR_COLOR = EVENT_COLORS.blue.hex;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Stripe colour of an external calendar: the user's palette pick
 * (`calendar_source_calendars.color`, a palette key) wins over the
 * provider's colour, which is used only if it's a plain `#rrggbb` — it comes
 * from outside and ends up in inline styles.
 */
export function resolveExternalCalendarColor(color: string | null, providerColor: string | null): string {
  if (color && isEventColorKey(color)) return EVENT_COLORS[color].hex;
  if (providerColor && HEX_COLOR.test(providerColor)) return providerColor.toLowerCase();
  return DEFAULT_EXTERNAL_CALENDAR_COLOR;
}

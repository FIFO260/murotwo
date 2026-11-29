export type ThemeId = "ink-violet" | "midnight" | "amber" | "ember";

export const DEFAULT_THEME: ThemeId = "ink-violet";

export const THEMES: ReadonlyArray<{ id: ThemeId; label: string }> = [
  { id: "ink-violet", label: "Ink Violet" },
  { id: "midnight", label: "Midnight" },
  { id: "amber", label: "Amber" },
  { id: "ember", label: "Ember" },
];

export function isThemeId(value: string): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/**
 * Each theme's accent pair (--accent, --accent-contrast in globals.css) — a
 * theme is its colours only, never the background (F7 N0). Used for the
 * swatches in Nastavenia; keep in sync with globals.css.
 */
export const THEME_ACCENTS: Record<ThemeId, readonly [string, string]> = {
  "ink-violet": ["#7c5cff", "#c6f432"],
  midnight: ["#38d4f0", "#6c7cff"],
  amber: ["#f97316", "#d9c9a8"],
  ember: ["#b44cf0", "#d8b4fe"],
};

/** A built-in theme or the user's own pair (user_settings.custom_accent*, M9). */
export type ThemeChoice = ThemeId | "custom";
export const CUSTOM_THEME = "custom" as const;

export function themeLabel(choice: ThemeChoice): string {
  return choice === CUSTOM_THEME ? "Vlastné" : (THEMES.find((theme) => theme.id === choice)?.label ?? "");
}

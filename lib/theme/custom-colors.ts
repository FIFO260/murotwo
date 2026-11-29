/**
 * Custom theme colours (F7, the owner 28. 11. 2026): two hex colours with the same
 * roles as a built-in theme's pair — primary (--accent: buttons, focus ring,
 * active states, chart 1) and secondary (--accent-contrast: chart 2, dots).
 * Everything here is pure so the contrast rules can be unit-tested; the app
 * never stores a pair that fails `checkReadability`.
 */

import { GLASS_CEILING, GLASS_FILL, type Rgb } from "@/lib/theme/glass-floor";

export type { Rgb };

const HEX = /^#([0-9a-f]{6})$/i;

export function normalizeHex(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (!value.startsWith("#")) value = `#${value}`;
  if (/^#[0-9a-f]{3}$/.test(value)) value = `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
  return HEX.test(value) ? value : null;
}

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** WCAG 2.x relative luminance. */
export function luminance({ r, g, b }: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function over(top: Rgb, alpha: number, under: Rgb): Rgb {
  return {
    r: top.r * alpha + under.r * (1 - alpha),
    g: top.g * alpha + under.g * (1 - alpha),
    b: top.b * alpha + under.b * (1 - alpha),
  };
}

/**
 * Accents are checked against the glass ceiling — the brightest any glass
 * surface may be over any background (lib/theme/glass-floor). The ceiling is
 * enforced structurally, so a pair that passes here passes over uploads too.
 */
export const REFERENCE_GLASS: Rgb = GLASS_CEILING;
/** The measured worst case of the built-in video at today's 45 % scrim — for information (block A). */
export const BRIGHTEST_GLASS = over(GLASS_FILL, 0.45, over({ r: 0, g: 0, b: 0 }, 0.45, { r: 216, g: 224, b: 241 }));
/** Same as --accent-foreground in globals.css. */
export const DARK_FOREGROUND: Rgb = { r: 10, g: 10, b: 16 };
const WHITE: Rgb = { r: 255, g: 255, b: 255 };

/** WCAG 1.4.11 non-text (accent fills, rings, chart marks) and 1.4.3 body text on a primary button. */
export const MIN_UI_CONTRAST = 3;
export const MIN_TEXT_CONTRAST = 4.5;

export type ReadabilityCheck = {
  id: "primary-on-glass" | "text-on-primary" | "secondary-on-glass";
  label: string;
  ratio: number;
  required: number;
  passes: boolean;
};

/** Dark text where it reads, white otherwise — the button label colour for this primary. */
export function foregroundFor(primary: Rgb): Rgb {
  return contrastRatio(primary, DARK_FOREGROUND) >= contrastRatio(primary, WHITE) ? DARK_FOREGROUND : WHITE;
}

export function checkReadability(primaryHex: string, secondaryHex: string): ReadabilityCheck[] {
  const primary = hexToRgb(primaryHex);
  const secondary = hexToRgb(secondaryHex);
  const checks: Omit<ReadabilityCheck, "passes">[] = [
    {
      id: "primary-on-glass",
      label: "Hlavná farba na skle (tlačidlá, výber, rámik fokusu)",
      ratio: contrastRatio(primary, REFERENCE_GLASS),
      required: MIN_UI_CONTRAST,
    },
    {
      id: "text-on-primary",
      label: "Text na tlačidle v hlavnej farbe",
      ratio: contrastRatio(primary, foregroundFor(primary)),
      required: MIN_TEXT_CONTRAST,
    },
    {
      id: "secondary-on-glass",
      label: "Druhá farba na skle (grafy, bodky)",
      ratio: contrastRatio(secondary, REFERENCE_GLASS),
      required: MIN_UI_CONTRAST,
    },
  ];
  return checks.map((check) => ({ ...check, passes: check.ratio >= check.required }));
}

export function isReadable(primaryHex: string, secondaryHex: string): boolean {
  return checkReadability(primaryHex, secondaryHex).every((check) => check.passes);
}

// HSL — only to move lightness while keeping hue and saturation.
type Hsl = { h: number; s: number; l: number };

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  if (s === 0) return { r: l * 255, g: l * 255, b: l * 255 };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return { r: hue(h + 1 / 3) * 255, g: hue(h) * 255, b: hue(h - 1 / 3) * 255 };
}

/**
 * The smallest lightness increase (same hue and saturation) that makes `hex`
 * pass `ok`. Surfaces are dark, so a failing accent is always too dark — and
 * a lighter accent also takes dark button text better. White always passes.
 */
function lightenUntil(hex: string, ok: (candidate: string) => boolean): string {
  if (ok(hex)) return hex;
  const hsl = rgbToHsl(hexToRgb(hex));
  for (let l = hsl.l; l <= 1; l += 0.005) {
    const candidate = rgbToHex(hslToRgb({ ...hsl, l }));
    if (ok(candidate)) return candidate;
  }
  return "#ffffff";
}

/** "Upraviť pre čitateľnosť": each colour moved as little as needed; already-readable ones stay as they are. */
export function adjustForReadability(primaryHex: string, secondaryHex: string): { primary: string; secondary: string } {
  const primary = lightenUntil(primaryHex, (candidate) =>
    checkReadability(candidate, secondaryHex)
      .filter((check) => check.id !== "secondary-on-glass")
      .every((check) => check.passes),
  );
  const secondary = lightenUntil(secondaryHex, (candidate) =>
    checkReadability(primary, candidate).every((check) => check.passes),
  );
  return { primary, secondary };
}

/**
 * CSS custom properties for a readable pair, set on <html> when the theme is
 * 'custom'. The built-in themes define --accent and --accent-contrast in
 * globals.css; the rest is derived here so a custom pair behaves the same.
 */
export function customThemeTokens(primaryHex: string, secondaryHex: string): Record<string, string> {
  const primary = hexToRgb(primaryHex);
  const hover = rgbToHex(hslToRgb({ ...rgbToHsl(primary), l: Math.min(1, rgbToHsl(primary).l + 0.06) }));
  return {
    "--accent": primaryHex,
    "--accent-contrast": secondaryHex,
    "--accent-foreground": rgbToHex(foregroundFor(primary)),
    "--accent-hover": hover,
    "--accent-soft": `rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.16)`,
    "--focus-ring": primaryHex,
    "--chart-1": primaryHex,
    "--chart-2": secondaryHex,
  };
}

const ratioFormatter = new Intl.NumberFormat("sk-SK", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Rounded down: a failing 2.99 must read "2,9", never the "3,0" it doesn't reach. */
export function formatRatio(ratio: number): string {
  return ratioFormatter.format(Math.floor(ratio * 10) / 10);
}

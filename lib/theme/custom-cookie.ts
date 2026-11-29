import { customThemeTokens, normalizeHex } from "@/lib/theme/custom-colors";

/**
 * The custom pair on this device, for the pre-paint script: "pppppp.ssssss.ffffff.hhhhhh" — primary,
 * secondary, button-text and hover colour as bare lower-case hex. Only [0-9a-f.] so it needs no cookie
 * encoding, and the script derives nothing but the soft tint (a plain rgba of the primary), which keeps
 * the inline script tiny while the colour maths stays in tested TS (custom-colors.ts).
 */
export const CUSTOM_THEME_COOKIE = "theme-custom";

const COOKIE_PATTERN = /^([0-9a-f]{6})\.([0-9a-f]{6})\.([0-9a-f]{6})\.([0-9a-f]{6})$/;

export function encodeCustomThemeCookie(primary: string, secondary: string): string {
  const tokens = customThemeTokens(primary, secondary);
  return [tokens["--accent"], tokens["--accent-contrast"], tokens["--accent-foreground"], tokens["--accent-hover"]]
    .map((hex) => hex.slice(1))
    .join(".");
}

function tokensFromParts(primary: string, secondary: string, foreground: string, hover: string) {
  const n = Number.parseInt(primary, 16);
  return {
    "--accent": `#${primary}`,
    "--accent-contrast": `#${secondary}`,
    "--accent-foreground": `#${foreground}`,
    "--accent-hover": `#${hover}`,
    "--accent-soft": `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.16)`,
    "--focus-ring": `#${primary}`,
    "--chart-1": `#${primary}`,
    "--chart-2": `#${secondary}`,
  };
}

export function decodeCustomThemeCookie(
  value: string | undefined,
): { colors: [string, string]; tokens: Record<string, string> } | null {
  const match = value ? COOKIE_PATTERN.exec(value) : null;
  if (!match) return null;
  const [, primary, secondary, foreground, hover] = match;
  const colors: [string, string] = [normalizeHex(primary)!, normalizeHex(secondary)!];
  return { colors, tokens: tokensFromParts(primary, secondary, foreground, hover) };
}

/**
 * Runs in <head> before first paint (app/layout.tsx): stamps data-theme from the `theme` cookie and, for
 * 'custom', sets the pair's tokens inline — the same values decodeCustomThemeCookie gives the server
 * (a unit test runs both). A custom choice without a valid colour cookie stays on the default theme.
 */
export function themeInitScript(): string {
  return `(function(){try{
var c=document.cookie,t=c.match(/(?:^|; )theme=([^;]+)/);if(!t)return;t=decodeURIComponent(t[1]);
var r=document.documentElement;
if(t!=="custom"){r.setAttribute("data-theme",t);return;}
var m=c.match(/(?:^|; )${CUSTOM_THEME_COOKIE}=([0-9a-f]{6})\\.([0-9a-f]{6})\\.([0-9a-f]{6})\\.([0-9a-f]{6})(?:;|$)/);if(!m)return;
var n=parseInt(m[1],16),s=r.style;r.setAttribute("data-theme","custom");
s.setProperty("--accent","#"+m[1]);s.setProperty("--accent-contrast","#"+m[2]);
s.setProperty("--accent-foreground","#"+m[3]);s.setProperty("--accent-hover","#"+m[4]);
s.setProperty("--accent-soft","rgba("+((n>>16)&255)+", "+((n>>8)&255)+", "+(n&255)+", 0.16)");
s.setProperty("--focus-ring","#"+m[1]);s.setProperty("--chart-1","#"+m[1]);s.setProperty("--chart-2","#"+m[2]);
}catch(e){}})();`;
}

import "server-only";

import { cookies } from "next/headers";

import { THEME_COOKIE } from "@/lib/theme/cookie";
import { CUSTOM_THEME_COOKIE, decodeCustomThemeCookie } from "@/lib/theme/custom-cookie";
import { CUSTOM_THEME, DEFAULT_THEME, isThemeId, type ThemeChoice } from "@/lib/theme/themes";

/**
 * Server-side read of the same cookie THEME_INIT_SCRIPT (app/layout.tsx)
 * reads client-side before first paint. Server Components that render
 * ThemeSwitcher must pass its result down as `initialTheme` — without it,
 * SSR always assumes DEFAULT_THEME, which mismatches whatever the client
 * script actually stamps on <html> for any visitor whose saved theme isn't
 * the default. React does not self-correct that mismatch ("This won't be
 * patched up"), so the switcher gets stuck showing the wrong button as
 * active until the user clicks something — a real, confirmed bug (see
 * vault/wiki/log.md).
 */
export async function getCurrentTheme(): Promise<ThemeChoice> {
  return (await getThemeFromCookies()).theme;
}

/**
 * The theme and, when saved on this device, the custom pair — the same reading THEME_INIT_SCRIPT does.
 * 'custom' only with a valid colour cookie; otherwise the script stays on the default, and so does this.
 */
export async function getThemeFromCookies(): Promise<{ theme: ThemeChoice; customColors: [string, string] | null }> {
  const cookieStore = await cookies();
  const value = cookieStore.get(THEME_COOKIE)?.value;
  const custom = decodeCustomThemeCookie(cookieStore.get(CUSTOM_THEME_COOKIE)?.value);
  const customColors = custom?.colors ?? null;
  if (value === CUSTOM_THEME) return { theme: customColors ? CUSTOM_THEME : DEFAULT_THEME, customColors };
  return { theme: value && isThemeId(value) ? value : DEFAULT_THEME, customColors };
}

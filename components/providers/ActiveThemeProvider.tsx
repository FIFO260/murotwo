"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { customThemeTokens } from "@/lib/theme/custom-colors";
import { CUSTOM_THEME, type ThemeChoice } from "@/lib/theme/themes";

type ActiveThemeContextValue = {
  theme: ThemeChoice;
  setActiveTheme: (theme: ThemeChoice) => void;
  /** The saved custom pair on this device (cookie) or after saving it here; null if there is none. */
  customColors: [string, string] | null;
  setCustomColors: (colors: [string, string]) => void;
  /** The custom-colour picker previews its own tokens; the provider steps back meanwhile. */
  setPreviewing: (previewing: boolean) => void;
};

const ActiveThemeContext = createContext<ActiveThemeContextValue | null>(null);

/** Sets a custom pair's tokens on <html> (inline wins over [data-theme]); returns the function that removes them. */
export function applyCustomTokens(primary: string, secondary: string): () => void {
  const root = document.documentElement;
  const tokens = customThemeTokens(primary, secondary);
  for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
  return () => {
    for (const name of Object.keys(tokens)) root.style.removeProperty(name);
  };
}

/**
 * Single source of truth for "which theme is active" on the client, shared
 * by every control that can change or display it (the Nastavenia theme tiles,
 * CommandPalette's theme group). Without this, each control tracked its
 * own local useState copy — switching via the palette correctly updated
 * the DOM/accent, but the old topbar ThemeMenu's label went stale,
 * showing the *previous* theme's name. Confirmed live, not theoretical.
 *
 * It lives in Shell, so it also keeps a custom pair applied on every page:
 * the pre-paint script sets the tokens on first load, this effect owns them
 * afterwards (and removes them when a built-in theme is chosen).
 */
export function ActiveThemeProvider({
  initialTheme,
  initialCustomColors = null,
  children,
}: {
  initialTheme: ThemeChoice;
  initialCustomColors?: [string, string] | null;
  children: ReactNode;
}) {
  const [theme, setActiveTheme] = useState<ThemeChoice>(initialTheme);
  const [customColors, setCustomColors] = useState<[string, string] | null>(initialCustomColors);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (previewing || theme !== CUSTOM_THEME || !customColors) return;
    return applyCustomTokens(customColors[0], customColors[1]);
  }, [theme, customColors, previewing]);

  return (
    <ActiveThemeContext.Provider value={{ theme, setActiveTheme, customColors, setCustomColors, setPreviewing }}>
      {children}
    </ActiveThemeContext.Provider>
  );
}

export function useActiveTheme() {
  const ctx = useContext(ActiveThemeContext);
  if (!ctx) throw new Error("useActiveTheme must be used within ActiveThemeProvider");
  return ctx;
}

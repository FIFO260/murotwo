"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { ShellSettings } from "@/lib/settings/queries";

const ShellSettingsContext = createContext<ShellSettings | null>(null);

/**
 * user_settings every page may need (calendar shortcuts now, the custom
 * background in block V), read once in Shell. Values come from the server;
 * a settings action revalidates the layout, so this re-renders with them.
 */
export function ShellSettingsProvider({ settings, children }: { settings: ShellSettings; children: ReactNode }) {
  return <ShellSettingsContext.Provider value={settings}>{children}</ShellSettingsContext.Provider>;
}

export function useShellSettings(): ShellSettings {
  const ctx = useContext(ShellSettingsContext);
  if (!ctx) throw new Error("useShellSettings must be used within ShellSettingsProvider");
  return ctx;
}

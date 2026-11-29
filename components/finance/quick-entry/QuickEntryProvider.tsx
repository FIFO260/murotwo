"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import type { ParsedQuickEntry } from "@/lib/finance/quick-entry/suggest";

/**
 * Where the form starts: the palette's parse of "12,50 lidl", or a whole row
 * for "Zopakovať dnes" (explicit category and account instead of history's).
 */
export type QuickEntryPrefill = ParsedQuickEntry & { categoryId?: string | null; accountId?: string };

type QuickEntryContextValue = {
  open: boolean;
  prefill: QuickEntryPrefill | null;
  openQuickEntry: (prefill?: QuickEntryPrefill) => void;
  setOpen: (open: boolean) => void;
};

const QuickEntryContext = createContext<QuickEntryContextValue | null>(null);

/** Ctrl/Cmd+Shift+E — a modifier chord, never a single key (WCAG 2.1.4). */
export function isQuickEntryShortcut(event: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">) {
  return event.key.toLowerCase() === "e" && event.shiftKey && !event.altKey && (event.metaKey || event.ctrlKey);
}

/**
 * Owns the quick-entry overlay's open state and the global shortcut, the same
 * way CommandPaletteProvider owns Ctrl/Cmd+K — Topbar "+", the mobile Fab and
 * the palette all open it through useQuickEntry().
 */
export function QuickEntryProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [prefill, setPrefill] = useState<QuickEntryPrefill | null>(null);

  const openQuickEntry = useCallback((next?: QuickEntryPrefill) => {
    setPrefill(next ?? null);
    setOpen(true);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isQuickEntryShortcut(event)) return;
      event.preventDefault();
      setPrefill(null);
      setOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const value = useMemo(() => ({ open, prefill, openQuickEntry, setOpen }), [open, prefill, openQuickEntry]);

  return <QuickEntryContext.Provider value={value}>{children}</QuickEntryContext.Provider>;
}

export function useQuickEntry() {
  const context = useContext(QuickEntryContext);
  if (!context) throw new Error("useQuickEntry must be used inside QuickEntryProvider");
  return context;
}

"use client";

import { useState } from "react";

import { setTheme } from "@/lib/theme/actions";
import { THEMES, type ThemeId } from "@/lib/theme/themes";
import { cn } from "@/lib/utils";

type ThemeSwitcherProps = {
  /**
   * The caller (a Server Component) must read this via
   * lib/theme/get-current-theme.ts and pass it down. Guessing it
   * client-side from `document.documentElement`'s data-theme attribute
   * (the previous approach) reads the right value but still mismatches
   * SSR, which has no way to know the visitor's cookie without this prop —
   * React detects that hydration mismatch and does NOT self-correct it
   * ("This won't be patched up"), leaving the wrong button stuck active
   * until the next click. See get-current-theme.ts for the full story.
   */
  initialTheme: ThemeId;
};

/**
 * Temporary, minimal switcher to verify the theme-persistence mechanism
 * (step 13). The real control lives in Topbar (step 20) / CommandPalette
 * (step 22) — this gets removed once Overview is rebuilt in steps 23-26.
 */
export function ThemeSwitcher({ initialTheme }: ThemeSwitcherProps) {
  const [active, setActive] = useState<ThemeId>(initialTheme);
  const [pending, setPending] = useState<ThemeId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSelect(id: ThemeId) {
    setPending(id);
    setError(null);
    const result = await setTheme(id);
    if (result.error) {
      setError(result.error);
    } else {
      document.documentElement.setAttribute("data-theme", id);
      setActive(id);
    }
    setPending(null);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {THEMES.map((theme) => (
        <button
          key={theme.id}
          type="button"
          onClick={() => handleSelect(theme.id)}
          disabled={pending === theme.id}
          aria-pressed={active === theme.id}
          className={cn(
            "rounded-glass-sm border px-3 py-1 text-sm text-text-primary disabled:opacity-50",
            active === theme.id
              ? "border-[var(--accent)] bg-accent/25 ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-black"
              : "border-white/20 bg-white/5 hover:bg-white/10",
          )}
        >
          {theme.label}
        </button>
      ))}
      {error && <p className="text-sm text-negative">{error}</p>}
    </div>
  );
}

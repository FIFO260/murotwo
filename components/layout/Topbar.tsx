"use client";

import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { useCommandPalette } from "@/components/layout/CommandPaletteProvider";
import { useCreateAction } from "@/components/layout/CreateActionProvider";
import { useShellSettings } from "@/components/providers/ShellSettingsProvider";
import { GlassButton } from "@/components/glass";
import { glassSurface } from "@/lib/glass";
import { getGreeting } from "@/lib/greeting";

export function Topbar() {
  const { openPalette } = useCommandPalette();
  const createAction = useCreateAction();
  // Nastavenia → Profil (F7 PUB); without a name the greeting stands alone.
  const { displayName } = useShellSettings();
  const [now, setNow] = useState<Date | null>(null);

  // null on first render (server + client agree: nothing date-specific
  // rendered yet), filled in after mount — avoids baking the server's
  // render-time clock into the HTML and racing the client's real one. A
  // lazy useState initializer can't substitute here (unlike ThemeSwitcher's
  // cookie read): it would run fresh on the client at hydration time too,
  // producing a *different* clock value than SSR baked in — exactly the
  // mismatch this avoids. Intentional exception to react-hooks/set-state-in-effect.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
    // The time is shown to the minute (it replaced the Overview's clock card, F7 block A): tick on the minute.
    let interval: ReturnType<typeof setInterval> | undefined;
    const align = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(align);
      clearInterval(interval);
    };
  }, []);

  // CSS `capitalize` title-cases every word, not just the first ("Streda 11.
  // Novembra" — confirmed live) — sk-SK weekday/month names are lowercase by
  // convention, only the leading letter of the whole label should be upper.
  const rawDateLabel = now
    ? new Intl.DateTimeFormat("sk-SK", { weekday: "long", day: "numeric", month: "long" }).format(now)
    : "";
  const dateLabel = rawDateLabel && rawDateLabel.charAt(0).toUpperCase() + rawDateLabel.slice(1);
  const timeLabel = now ? new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(now) : "";

  return (
    <header
      className={glassSurface(
        "strong",
        // Phones: an ordinary block at the top of the page that scrolls away with it, same margin as the cards.
        // Desktop: sticky (an iPad standalone app still has a status-bar inset to clear).
        "z-30 flex items-center gap-3 px-4 py-3 lg:sticky lg:top-[calc(0.75rem+env(safe-area-inset-top))]",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate font-display text-base font-semibold text-text-primary">
          {now ? (displayName ? `${getGreeting(now)}, ${displayName}` : getGreeting(now)) : "Life Dashboard"}
        </p>
        {/* Always rendered (a no-break space before mount): the header keeps its height when the date and time
            arrive after hydration. */}
        <p className="truncate text-xs tabular-nums text-text-muted">
          {dateLabel ? `${dateLabel} · ${timeLabel}` : "\u00a0"}
        </p>
      </div>

      <button
        type="button"
        onClick={openPalette}
        className="hidden items-center gap-2 rounded-glass-sm bg-white/5 px-3 py-2 text-sm text-text-muted hover:bg-white/10 hover:text-text-primary sm:flex"
      >
        <Search className="size-4" aria-hidden />
        <span>Hľadať…</span>
        <kbd className="ml-4 rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-text-muted">⌘K</kbd>
      </button>

      <button
        type="button"
        onClick={openPalette}
        aria-label="Hľadať"
        className={
          "touch-target flex size-9 items-center justify-center rounded-glass-sm text-text-muted hover:bg-white/5 " +
          "hover:text-text-primary sm:hidden"
        }
      >
        <Search className="size-4.5" aria-hidden />
      </button>

      {/* Desktop only: phones have the floating + (Fab) for the same thing. Follows the page (CreateActionProvider). */}
      <GlassButton
        variant="icon"
        aria-label={createAction.label}
        title={createAction.label}
        className="hidden lg:inline-flex"
        onClick={createAction.run}
      >
        <Plus className="size-4.5" />
      </GlassButton>
    </header>
  );
}

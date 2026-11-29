"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import {
  GlassSheet,
  GlassSheetClose,
  GlassSheetContent,
  GlassSheetTitle,
} from "@/components/glass";
import { glassSurface } from "@/lib/glass";
import { BOTTOM_NAV_MORE, BOTTOM_NAV_PRIMARY, isNavItemActive } from "@/lib/nav-items";
import { cn } from "@/lib/utils";

/**
 * Active item: tinted fill and an accent icon, but a white label — accent text at 11 px measured 3.26 : 1 on the
 * tint (axe, F7 block A), and a custom accent is only promised 3 : 1. Same rule as GlassTabsTrigger.
 */
const ACTIVE = "bg-accent/15 text-text-primary [&>svg]:text-accent";

export function BottomNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = BOTTOM_NAV_MORE.some((item) => isNavItemActive(pathname, item.href));

  return (
    <>
      {/* A glass pill resting on the home-indicator area, which shows only the background (the page scroll area
          ends at the same edge — ShellScroll). Fixed 4rem tall: the shell padding and the + button build on it. */}
      <nav
        aria-label="Hlavná navigácia"
        className={glassSurface(
          "strong",
          "fixed inset-x-3 bottom-[var(--shell-bottom)] z-30 flex h-16 items-center justify-around gap-1 px-2 lg:hidden",
        )}
      >
        {BOTTOM_NAV_PRIMARY.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(pathname, item.href);
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 rounded-glass-sm px-2 py-1.5 text-text-secondary",
                active && ACTIVE,
              )}
            >
              <Icon className="size-5" aria-hidden />
              <span className="text-[11px]">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex flex-1 flex-col items-center gap-0.5 rounded-glass-sm px-2 py-1.5 text-text-secondary",
            moreActive && ACTIVE,
          )}
        >
          <MoreHorizontal className="size-5" aria-hidden />
          <span className="text-[11px]">Viac</span>
        </button>
      </nav>

      <GlassSheet open={moreOpen} onOpenChange={setMoreOpen}>
        <GlassSheetContent side="bottom">
          <GlassSheetTitle className="font-display text-lg font-semibold">Viac</GlassSheetTitle>
          <nav aria-label="Ďalšie sekcie" className="mt-4 flex flex-col gap-1">
            {BOTTOM_NAV_MORE.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(pathname, item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-glass-sm px-3 py-3 text-sm font-medium text-text-secondary",
                    "hover:bg-white/5 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2",
                    "focus-visible:ring-[var(--focus-ring)]",
                    active && ACTIVE,
                  )}
                >
                  <Icon className="size-4.5" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <GlassSheetClose className="mt-4 w-full rounded-glass-sm bg-white/5 py-2.5 text-sm text-text-secondary">
            Zavrieť
          </GlassSheetClose>
        </GlassSheetContent>
      </GlassSheet>
    </>
  );
}

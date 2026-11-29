"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The page column. Below `lg` it is its own scroll area between the safe areas — from under the status bar down
 * to the home indicator — so, like a native app, only the background shows behind the notch and below the bottom
 * nav while content scrolls (F7 block I, iPhone). From `lg` up the document scrolls as before.
 *
 * Next resets the window scroll on navigation, not this element's, so a new page would open where the last one
 * was scrolled to: reset it on every path change.
 */
export function ShellScroll({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div
      ref={ref}
      data-shell-scroll
      className={cn(
        "max-lg:fixed max-lg:inset-x-0 max-lg:top-[env(safe-area-inset-top)] max-lg:bottom-[var(--shell-bottom)]",
        // iOS (installed PWA) let composited children — the finance sub-nav's mask-image fade — paint past this
        // scroller's own clip, up under the status bar (F7 block A). An explicit clip-path clips every layer.
        "max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:[clip-path:inset(0)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

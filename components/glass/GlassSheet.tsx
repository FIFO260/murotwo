"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { cn } from "@/lib/utils";

export const GlassSheet = Dialog.Root;
export const GlassSheetTrigger = Dialog.Trigger;
export const GlassSheetTitle = Dialog.Title;
export const GlassSheetDescription = Dialog.Description;
export const GlassSheetClose = Dialog.Close;

type Side = "left" | "right" | "bottom" | "responsive";

const sideClasses: Record<Side, string> = {
  left: "inset-y-0 left-0 h-full w-full max-w-sm",
  right: "inset-y-0 right-0 h-full w-full max-w-sm",
  // Home indicator on iPhone: the last row stays above it (F7 block I).
  bottom: "inset-x-0 bottom-0 max-h-[85vh] w-full rounded-b-none pb-[max(1.5rem,env(safe-area-inset-bottom))]",
  // Bottom sheet on mobile (thumb reach, matches the project's mobile-first
  // nav), right-docked panel on desktop (lg: and up — same breakpoint the
  // Sidebar/BottomNav split already uses) — same look as `right` there.
  responsive:
    "inset-x-0 bottom-0 max-h-[85vh] w-full rounded-b-none pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pb-6 " +
    "lg:inset-x-auto lg:inset-y-0 lg:bottom-auto lg:right-0 lg:left-auto lg:h-full lg:max-h-none lg:w-full lg:max-w-sm lg:rounded-b-glass",
};

type GlassSheetContentProps = ComponentPropsWithoutRef<typeof Dialog.Content> & {
  side?: Side;
};

export function GlassSheetContent({ side = "bottom", className, children, style, ...props }: GlassSheetContentProps) {
  // iOS keeps the layout viewport under the keyboard: lift a bottom sheet above it and shorten it to fit, so
  // "Uložiť" stays reachable (plan F7 §7). 0 everywhere else, so nothing changes there.
  const inset = useKeyboardInset();
  const lifted =
    inset > 0 && (side === "bottom" || side === "responsive")
      ? { bottom: inset, maxHeight: `calc(100dvh - ${inset}px - 0.75rem)` }
      : null;
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <Dialog.Content
        className={glassSurface(
          "strong",
          cn("fixed z-50 p-6 text-text-primary", sideClasses[side], className),
        )}
        style={lifted ? { ...style, ...lifted } : style}
        {...props}
      >
        {children}
        {/* size-8 hit area around the 16px glyph: the bare icon was a 16px tap target (F4 audit). */}
        <Dialog.Close className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-glass-sm text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]">
          <X className="size-4" />
          <span className="sr-only">Zavrieť</span>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

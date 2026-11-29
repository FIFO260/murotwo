"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";

import {
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
  GlassSheet,
  GlassSheetContent,
  GlassSheetTitle,
  GlassSheetTrigger,
} from "@/components/glass";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { cn } from "@/lib/utils";

/**
 * A popover on desktop, a bottom sheet on phones. A popover over the
 * calendar on a 390px screen let the grid show through its glass and opened
 * out of thumb reach (A17 critique); the sheet has a dim overlay and sits at
 * the bottom edge.
 */
export function ResponsiveOverlay({
  open,
  onOpenChange,
  trigger,
  title,
  showTitle = false,
  align,
  className,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Rendered `asChild` — must be a single focusable element. */
  trigger: ReactNode;
  /** The sheet's dialog title (screen readers); the popover uses it as its label. */
  title: string;
  /** Show the title as a heading in the sheet (when the body doesn't already show it). */
  showTitle?: boolean;
  align?: ComponentPropsWithoutRef<typeof GlassPopoverContent>["align"];
  /** Layout of the content box, shared by both variants (width applies to the popover only). */
  className?: string;
  children: ReactNode;
}) {
  const isPhone = useIsPhone();

  if (isPhone) {
    return (
      <GlassSheet open={open} onOpenChange={onOpenChange}>
        <GlassSheetTrigger asChild>{trigger}</GlassSheetTrigger>
        <GlassSheetContent
          side="bottom"
          aria-describedby={undefined}
          className={cn("overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]", className, "w-full")}
        >
          <GlassSheetTitle className={showTitle ? "mb-3 pr-8 font-display text-lg font-semibold" : "sr-only"}>
            {title}
          </GlassSheetTitle>
          {children}
        </GlassSheetContent>
      </GlassSheet>
    );
  }

  return (
    <GlassPopover open={open} onOpenChange={onOpenChange}>
      <GlassPopoverTrigger asChild>{trigger}</GlassPopoverTrigger>
      <GlassPopoverContent align={align} className={className} aria-label={title}>
        {children}
      </GlassPopoverContent>
    </GlassPopover>
  );
}

"use client";

import { Popover } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

export const GlassPopover = Popover.Root;
export const GlassPopoverTrigger = Popover.Trigger;
export const GlassPopoverAnchor = Popover.Anchor;
export const GlassPopoverClose = Popover.Close;

type GlassPopoverContentProps = ComponentPropsWithoutRef<typeof Popover.Content>;

/**
 * Floating panel anchored to a trigger (calendar event detail, layer
 * switches). Portalled so it escapes the calendar card's overflow, and
 * `strong` glass like dialogs — it sits above a `glass` card, so it must
 * be a different level, never glass-on-glass of the same strength.
 */
export function GlassPopoverContent({ className, sideOffset = 8, ...props }: GlassPopoverContentProps) {
  return (
    <Popover.Portal>
      <Popover.Content
        sideOffset={sideOffset}
        collisionPadding={12}
        className={glassSurface(
          "strong",
          cn(
            "z-50 w-72 max-w-[calc(100vw-24px)] p-4 text-text-primary outline-none",
            "focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            className,
          ),
        )}
        {...props}
      />
    </Popover.Portal>
  );
}

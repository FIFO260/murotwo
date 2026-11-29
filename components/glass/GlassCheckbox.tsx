"use client";

import { Check } from "lucide-react";
import { Checkbox } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

type GlassCheckboxProps = ComponentPropsWithoutRef<typeof Checkbox.Root>;

export function GlassCheckbox({ className, ...props }: GlassCheckboxProps) {
  return (
    <Checkbox.Root
      className={cn(
        // size-6 (24px), not size-5 (20px): the WCAG 2.5.8 touch-target
        // minimum — found by /impeccable audit. The visible box itself is
        // the hit area here (unlike an icon-only button), so this grows
        // the affordance directly rather than via invisible padding.
        "flex size-6 shrink-0 items-center justify-center rounded-[6px] transition-opacity",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        "disabled:pointer-events-none disabled:opacity-50",
        // Unchecked has no content of its own — same functional-border
        // affordance as GlassInput/GlassSelectTrigger, not the rejected
        // card sheen (scoped to this empty state only). white/45, not /10:
        // the empty box measured ~1.3:1 against dark glass — under the 3:1
        // non-text minimum (WCAG 1.4.11, F5 E1 critique).
        "border border-white/45 bg-[var(--glass-subtle-bg)]",
        // Checked: accent fill carries the state, same as the active tab/
        // primary button — no border needed once there's a visible fill.
        "data-[state=checked]:border-transparent data-[state=checked]:bg-accent",
        className,
      )}
      {...props}
    >
      <Checkbox.Indicator>
        <Check className="size-4 text-accent-foreground" strokeWidth={3} />
      </Checkbox.Indicator>
    </Checkbox.Root>
  );
}

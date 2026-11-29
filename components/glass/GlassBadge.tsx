import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

type GlassBadgeProps = ComponentPropsWithoutRef<"span"> & {
  tone?: "neutral" | "positive" | "negative" | "warning" | "health";
};

// A near-solid dark base (glass-solid, not a tint of the tone color itself)
// + a matching 35%-tone border for identification. Tinting the background
// WITH the tone color (the old bg-positive/22 etc.) put each tone's text on
// a same-hue background — color-on-itself, which measured well under AA
// (negative text on its own 22%-tinted bg: 2.77:1). The same tone text on
// this neutral-dark base measures 5.1–7.2:1 (colorize pass, see
// globals.css's --accent-foreground comment for the same lesson applied to
// --accent).
const toneClasses: Record<NonNullable<GlassBadgeProps["tone"]>, string> = {
  neutral: "border border-white/15 bg-[var(--glass-strong-bg)] text-text-secondary",
  positive: "border border-positive/35 bg-[var(--glass-solid-bg)] text-positive",
  negative: "border border-negative/35 bg-[var(--glass-solid-bg)] text-negative",
  warning: "border border-warning/35 bg-[var(--glass-solid-bg)] text-warning",
  // F8: a booked check-up, in the "Zdravie" layer's teal (6.07:1 worst case).
  health: "border border-health/35 bg-[var(--glass-solid-bg)] text-health",
};

export function GlassBadge({ tone = "neutral", className, ...props }: GlassBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-glass-sm px-2.5 py-1 text-xs font-medium",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
